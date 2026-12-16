import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createHmac, timingSafeEqual } from 'crypto';
import { readFile } from 'fs/promises';
import { extname, resolve, sep } from 'path';
import { Repository } from 'typeorm';
import { Product } from '@features/products/entities/product.entity';
import { ShopeeShop } from './entities/shopee-shop.entity';
import { ShopeeItem } from './entities/shopee-item.entity';
import { SELLER_CENTRE_ITEM_URL, ShopAuth, ShopeeApiError, ShopeeClient, ShopeeEnv } from './shopee-client';
import {
  buildAttributeList,
  flattenCategories,
  htmlToShopeeText,
  missingMandatory,
  normalizeAttributes,
  SHOPEE_NAME_MAX,
  ShopeeAttribute,
  ShopeeCategory,
} from './shopee-mapper';
import { ShopeePublishDto } from './dto/shopee.dto';

const LANG = 'vi';
const CATEGORY_TTL_MS = 6 * 60 * 60 * 1000;
const STATE_TTL_S = 15 * 60;
/** Làm mới access token khi còn dưới 5 phút */
const REFRESH_MARGIN_MS = 5 * 60 * 1000;
const MAX_IMAGES = 9;
const IMAGE_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

/**
 * Đăng sản phẩm lên Shopee qua Shopee Open Platform v2.
 * Cấu hình (.env): SHOPEE_PARTNER_ID, SHOPEE_PARTNER_KEY, SHOPEE_ENV=test|live, SHOPEE_REDIRECT_URL.
 */
@Injectable()
export class ShopeeService {
  private readonly logger = new Logger(ShopeeService.name);
  private categoryCache: { env: ShopeeEnv; at: number; list: ShopeeCategory[] } | null = null;
  private refreshing: Promise<ShopAuth> | null = null;

  constructor(
    private readonly config: ConfigService,
    @InjectRepository(ShopeeShop) private readonly shops: Repository<ShopeeShop>,
    @InjectRepository(ShopeeItem) private readonly items: Repository<ShopeeItem>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
  ) {}

  /* ─── Cấu hình ─── */

  private get env(): ShopeeEnv {
    return this.config.get<string>('SHOPEE_ENV') === 'live' ? 'live' : 'test';
  }

  private get partnerId(): number {
    return Number(this.config.get<string>('SHOPEE_PARTNER_ID') || 0);
  }

  private get partnerKey(): string {
    return this.config.get<string>('SHOPEE_PARTNER_KEY') || '';
  }

  private get configured(): boolean {
    return this.partnerId > 0 && !!this.partnerKey;
  }

  private get frontendUrl(): string {
    return this.config.get<string>('FRONTEND_URL', 'http://localhost:5173').replace(/\/$/, '');
  }

  private get redirectUrl(): string {
    const port = this.config.get<string>('PORT', '3000');
    return this.config.get<string>('SHOPEE_REDIRECT_URL') || `http://localhost:${port}/api/v1/shopee/callback`;
  }

  private client(): ShopeeClient {
    if (!this.configured) {
      throw new BadRequestException(
        'Chưa cấu hình Shopee: thêm SHOPEE_PARTNER_ID và SHOPEE_PARTNER_KEY vào .env của backend rồi khởi động lại',
      );
    }
    return new ShopeeClient({ partnerId: this.partnerId, partnerKey: this.partnerKey, env: this.env });
  }

  /** Gọi Shopee, đổi lỗi Shopee thành 400 có thông điệp dễ đọc */
  private async call<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof ShopeeApiError) {
        throw new BadRequestException(`Shopee: ${e.message} (${e.code}${e.requestId ? `, request_id ${e.requestId}` : ''})`);
      }
      throw e;
    }
  }

  /* ─── Kết nối shop (OAuth) ─── */

  async status() {
    const shop = this.configured ? await this.shops.findOne({ where: { env: this.env }, order: { updated_at: 'DESC' } }) : null;
    return {
      configured: this.configured,
      env: this.env,
      redirect_url: this.redirectUrl,
      shop: shop
        ? {
            shop_id: shop.shop_id,
            shop_name: shop.shop_name,
            refresh_expires_at: shop.refresh_expires_at,
            connected_at: shop.created_at,
          }
        : null,
    };
  }

  /** state = "<hết hạn>.<hmac>" để callback biết yêu cầu xuất phát từ trang admin */
  private signState(exp: number) {
    return createHmac('sha256', this.partnerKey).update(`shopee-state:${exp}`).digest('hex').slice(0, 32);
  }

  authUrl() {
    const exp = Math.floor(Date.now() / 1000) + STATE_TTL_S;
    const redirect = new URL(this.redirectUrl);
    redirect.searchParams.set('state', `${exp}.${this.signState(exp)}`);
    return { url: this.client().authUrl(redirect.toString()) };
  }

  private verifyState(state: string | undefined): boolean {
    const [expStr, sig] = (state || '').split('.');
    const exp = Number(expStr);
    if (!exp || !sig || exp < Date.now() / 1000) return false;
    const expected = Buffer.from(this.signState(exp));
    const got = Buffer.from(sig);
    return expected.length === got.length && timingSafeEqual(expected, got);
  }

  /** Shopee chuyển hướng về đây sau khi chủ shop cấp quyền → đổi code lấy token. Trả URL trang admin để redirect. */
  async handleCallback(q: { code?: string; shop_id?: string; state?: string }): Promise<string> {
    const back = (params: Record<string, string>) =>
      `${this.frontendUrl}/admin/shopee?${new URLSearchParams(params).toString()}`;
    try {
      if (!this.verifyState(q.state)) return back({ error: 'Liên kết kết nối đã hết hạn hoặc không hợp lệ, hãy thử lại' });
      const shopId = Number(q.shop_id);
      if (!q.code || !shopId) return back({ error: 'Shopee không trả về code/shop_id (có thể bạn đã huỷ cấp quyền)' });

      const client = this.client();
      const tok = await client.getToken(q.code, shopId);
      await this.saveToken(String(shopId), tok.access_token, tok.refresh_token, tok.expire_in);

      // Tên shop chỉ để hiển thị — lỗi thì bỏ qua
      try {
        const info = await client.get<any>('/api/v2/shop/get_shop_info', { shopId, accessToken: tok.access_token });
        const name = info?.shop_name ?? info?.response?.shop_name;
        if (name) await this.shops.update({ shop_id: String(shopId) }, { shop_name: String(name).slice(0, 255) });
      } catch (e) {
        this.logger.warn(`get_shop_info lỗi: ${(e as Error).message}`);
      }
      return back({ connected: '1' });
    } catch (e) {
      this.logger.error(`Shopee callback lỗi: ${(e as Error).message}`);
      return back({ error: (e as Error).message.slice(0, 300) });
    }
  }

  private async saveToken(shopId: string, access: string, refresh: string, expireIn: number) {
    const now = Date.now();
    await this.shops.save(
      this.shops.create({
        shop_id: shopId,
        env: this.env,
        access_token: access,
        refresh_token: refresh,
        access_expires_at: new Date(now + (expireIn || 4 * 3600) * 1000),
        // Refresh token của Shopee sống 30 ngày, mỗi lần làm mới được cấp cái mới
        refresh_expires_at: new Date(now + 30 * 24 * 3600 * 1000),
      }),
    );
  }

  async disconnect() {
    await this.shops.delete({ env: this.env });
    return { disconnected: true };
  }

  /** Token còn hạn của shop đang kết nối; tự làm mới khi sắp hết */
  private async shopAuth(): Promise<ShopAuth> {
    const shop = await this.shops
      .createQueryBuilder('s')
      .addSelect(['s.access_token', 's.refresh_token'])
      .where('s.env = :env', { env: this.env })
      .orderBy('s.updated_at', 'DESC')
      .getOne();
    if (!shop) throw new BadRequestException('Chưa kết nối shop Shopee — vào trang "Kết nối Shopee" để cấp quyền');

    if (shop.access_expires_at.getTime() - Date.now() > REFRESH_MARGIN_MS) {
      return { shopId: Number(shop.shop_id), accessToken: shop.access_token };
    }
    if (shop.refresh_expires_at.getTime() < Date.now()) {
      throw new BadRequestException('Quyền truy cập shop Shopee đã hết hạn — hãy kết nối lại');
    }
    // Tránh 2 request cùng làm mới (refresh token cũ bị vô hiệu sau lần đầu)
    this.refreshing ??= (async () => {
      try {
        const tok = await this.call(() => this.client().refreshToken(shop.refresh_token, Number(shop.shop_id)));
        await this.saveToken(shop.shop_id, tok.access_token, tok.refresh_token, tok.expire_in);
        return { shopId: Number(shop.shop_id), accessToken: tok.access_token };
      } finally {
        this.refreshing = null;
      }
    })();
    return this.refreshing;
  }

  /* ─── Dữ liệu ngành hàng ─── */

  async categories(refresh = false): Promise<ShopeeCategory[]> {
    const c = this.categoryCache;
    if (!refresh && c && c.env === this.env && Date.now() - c.at < CATEGORY_TTL_MS) return c.list;
    const auth = await this.shopAuth();
    const res = await this.call(() =>
      this.client().get<any>('/api/v2/product/get_category', auth, { language: LANG }),
    );
    const list = flattenCategories(res?.response?.category_list ?? []);
    this.categoryCache = { env: this.env, at: Date.now(), list };
    return list;
  }

  async attributes(categoryId: number): Promise<ShopeeAttribute[]> {
    const auth = await this.shopAuth();
    const client = this.client();
    try {
      const res = await client.get<any>('/api/v2/product/get_attribute_tree', auth, {
        category_id_list: categoryId,
        language: LANG,
      });
      const list = normalizeAttributes(res?.response);
      if (list.length) return list;
    } catch (e) {
      // Một số app/tài khoản chưa có get_attribute_tree → dùng API cũ
      this.logger.warn(`get_attribute_tree lỗi, thử get_attributes: ${(e as Error).message}`);
    }
    const res = await this.call(() =>
      client.get<any>('/api/v2/product/get_attributes', auth, { category_id: categoryId, language: LANG }),
    );
    return normalizeAttributes(res?.response);
  }

  async brands(categoryId: number) {
    const auth = await this.shopAuth();
    const client = this.client();
    const out: { brand_id: number; name: string }[] = [];
    let mandatory = false;
    for (let offset = 0, page = 0; page < 20; page++) {
      const res = await this.call(() =>
        client.get<any>('/api/v2/product/get_brand_list', auth, {
          offset,
          page_size: 100,
          category_id: categoryId,
          status: 1,
          language: LANG,
        }),
      );
      const r = res?.response ?? {};
      mandatory ||= Boolean(r.is_mandatory);
      for (const b of r.brand_list ?? []) {
        out.push({ brand_id: Number(b.brand_id), name: String(b.display_brand_name || b.original_brand_name || '') });
      }
      if (!r.has_next_page) break;
      offset = Number(r.next_offset ?? offset + 100);
    }
    return { mandatory, list: out };
  }

  async logistics() {
    const auth = await this.shopAuth();
    const res = await this.call(() => this.client().get<any>('/api/v2/logistics/get_channel_list', auth));
    return (res?.response?.logistics_channel_list ?? [])
      .filter((c: any) => c.enabled)
      .map((c: any) => ({
        logistic_id: Number(c.logistics_channel_id),
        name: String(c.logistics_channel_name || `#${c.logistics_channel_id}`),
      }));
  }

  /* ─── Sản phẩm ─── */

  private async loadProduct(id: number) {
    const p = await this.products.findOne({
      where: { id },
      relations: { images: true, brand: true },
      order: { images: { sort_order: 'ASC' } },
    });
    if (!p) throw new NotFoundException('Không tìm thấy sản phẩm');
    return p;
  }

  /** Dữ liệu điền sẵn cho form đăng: lấy từ sản phẩm + lần đăng trước (nếu có) */
  async draft(productId: number) {
    const p = await this.loadProduct(productId);
    const shop = await this.shops.findOne({ where: { env: this.env }, order: { updated_at: 'DESC' } });
    const link = shop
      ? await this.items.findOne({ where: { product_id: productId, shop_id: shop.shop_id } })
      : null;
    const price = Number(p.discount_price || p.price || 0);
    const warnings: string[] = [];
    if (!(price > 0)) warnings.push('Sản phẩm đang có giá 0đ — nhập giá bán trên Shopee');
    if (!(p.stock > 0)) warnings.push('Tồn kho đang là 0 — Shopee sẽ hiển thị "Hết hàng"');
    if (!p.images?.length) warnings.push('Sản phẩm chưa có ảnh — Shopee bắt buộc ít nhất 1 ảnh');

    return {
      product: {
        id: p.id,
        name: p.name,
        sku: p.sku,
        price,
        stock: p.stock,
        brand_name: p.brand?.name ?? null,
        images: (p.images ?? []).slice(0, MAX_IMAGES).map((i) => i.image_url),
        /** Thông số kỹ thuật — extension dùng để điền "Thông tin chi tiết" trên Shopee */
        specs: (p.specs ?? []).slice(0, 100),
        warranty_months: p.warranty_months ?? null,
      },
      defaults: {
        item_name: p.name.slice(0, SHOPEE_NAME_MAX),
        description: htmlToShopeeText(p.description) || p.short_description || p.name,
        price,
        stock: p.stock,
      },
      linked: link
        ? {
            item_id: link.item_id,
            category_id: link.category_id,
            url: SELLER_CENTRE_ITEM_URL(link.item_id),
            last_payload: link.last_payload,
            updated_at: link.updated_at,
          }
        : null,
      warnings,
    };
  }

  /** Ảnh local (/picture/...) → upload lên Shopee media space → image_id */
  private async uploadImages(client: ShopeeClient, auth: ShopAuth, urls: string[]): Promise<string[]> {
    const root = resolve(process.cwd(), 'picture');
    const ids: string[] = [];
    for (const url of urls.slice(0, MAX_IMAGES)) {
      if (!url.startsWith('/picture/')) continue;
      const file = resolve(process.cwd(), '.' + url);
      if (!file.startsWith(root + sep)) continue;
      const mime = IMAGE_MIME[extname(file).toLowerCase()];
      if (!mime) continue;
      let buf: Buffer;
      try {
        buf = await readFile(file);
      } catch {
        this.logger.warn(`Không đọc được ảnh ${url}`);
        continue;
      }
      const form = new FormData();
      form.append('image', new Blob([new Uint8Array(buf)], { type: mime }), file.split(sep).pop());
      const res = await this.call(() => client.postMultipart<any>('/api/v2/media_space/upload_image', form, auth));
      const r = res?.response ?? {};
      const id = r.image_info?.image_id ?? r.image_info_list?.[0]?.image_info?.image_id;
      if (id) ids.push(String(id));
    }
    return ids;
  }

  async publish(productId: number, dto: ShopeePublishDto) {
    const p = await this.loadProduct(productId);
    const auth = await this.shopAuth();
    const client = this.client();

    // Kiểm tra thuộc tính bắt buộc trước khi tốn công upload ảnh
    const attrs = await this.attributes(dto.category_id);
    const missing = missingMandatory(attrs, dto.attributes);
    if (missing.length) throw new BadRequestException(`Thiếu thuộc tính bắt buộc: ${missing.join(', ')}`);

    const imageIds = await this.uploadImages(client, auth, (p.images ?? []).map((i) => i.image_url));
    if (!imageIds.length) throw new BadRequestException('Không upload được ảnh nào lên Shopee (cần ảnh JPG/PNG/WEBP)');

    const common = {
      item_name: dto.item_name.trim(),
      description: dto.description.trim(),
      description_type: 'normal',
      weight: dto.weight,
      dimension: { package_length: dto.length, package_width: dto.width, package_height: dto.height },
      logistic_info: dto.logistic_ids.map((id) => ({ logistic_id: id, enabled: true })),
      category_id: dto.category_id,
      image: { image_id_list: imageIds },
      brand: { brand_id: dto.brand.brand_id, original_brand_name: dto.brand.original_brand_name || 'NoBrand' },
      attribute_list: buildAttributeList(dto.attributes),
      item_status: dto.item_status,
      condition: 'NEW',
      item_sku: p.sku.slice(0, 100),
    };

    const shopId = String(auth.shopId);
    const link = await this.items.findOne({ where: { product_id: productId, shop_id: shopId } });
    let itemId: string;
    let action: 'created' | 'updated';

    if (link) {
      itemId = link.item_id;
      action = 'updated';
      const id = Number(itemId);
      await this.call(() => client.post('/api/v2/product/update_item', { item_id: id, ...common }, auth));
      await this.call(() =>
        client.post('/api/v2/product/update_price', { item_id: id, price_list: [{ original_price: dto.price }] }, auth),
      );
      await this.call(() =>
        client.post(
          '/api/v2/product/update_stock',
          { item_id: id, stock_list: [{ seller_stock: [{ stock: dto.stock }] }] },
          auth,
        ),
      );
    } else {
      const res = await this.call(() =>
        client.post<any>(
          '/api/v2/product/add_item',
          { ...common, original_price: dto.price, seller_stock: [{ stock: dto.stock }] },
          auth,
        ),
      );
      const id = res?.response?.item_id;
      if (!id) throw new BadRequestException('Shopee không trả về item_id');
      itemId = String(id);
      action = 'created';
    }

    const payload = { ...dto } as unknown as Record<string, unknown>;
    await this.items.save(
      this.items.create({
        ...(link ? { id: link.id } : {}),
        product_id: productId,
        shop_id: shopId,
        item_id: itemId,
        category_id: dto.category_id,
        last_payload: payload,
      }),
    );

    return { action, item_id: itemId, images: imageIds.length, url: SELLER_CENTRE_ITEM_URL(itemId) };
  }
}
