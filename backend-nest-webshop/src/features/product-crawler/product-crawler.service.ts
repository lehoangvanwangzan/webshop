import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as fs from 'fs';
import * as path from 'path';
import { Product } from '@features/products/entities/product.entity';
import { ProductImage } from '@features/products/entities/product-image.entity';
import { Category } from '@features/categories/entities/category.entity';
import { ChildCategory } from '@features/categories/entities/child-category.entity';
import { Brand } from '@features/brands/entities/brand.entity';
import { ProductsService } from '@features/products/products.service';
import type { CrawlerSource, CrawlListItem, CrawledProduct } from './sources/crawler-source';
import { RuijieReyeeSource } from './sources/ruijie-reyee.source';
import { GrandstreamSource } from './sources/grandstream.source';
import { CrawlerHttpError, fetchImage, fetchText } from './crawler-http';
import type { CrawlerImportDto } from './dto/crawler.dto';

const MAX_IMAGES = 9; // cùng giới hạn với ProductsService
/** Thư mục con chứa ảnh dùng trong mô tả (tách khỏi ảnh gallery) */
const DESC_DIR = 'mo-ta';

/** Cùng cách escape thuộc tính như khi source dựng HTML mô tả */
const escapeAttr = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const LIST_CACHE_MS = 10 * 60 * 1000;

/** So khớp model không phân biệt ký tự phụ: "RG-RAP2260(E)" ≈ "rg-rap2260e" ≈ "RAP2260E" */
export function modelKey(model: string): string {
  return model.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^RG/, '');
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 110);
}

export interface CrawlListRow extends Omit<CrawlListItem, 'thumbnail'> {
  existing_product: { id: number; sku: string; name: string } | null;
  /** Ảnh đại diện (URL trên trang hãng) nếu đã có trong bộ nhớ đệm; null = trang không có ảnh; undefined = chưa lấy */
  thumbnail?: string | null;
}

/** Bộ nhớ đệm ảnh đại diện lưu ra file để lần sau mở trang có ngay */
const THUMB_CACHE_FILE = path.join(process.cwd(), 'crawler-cache', 'thumbnails.json');
const THUMB_CONCURRENCY = 4;

export interface CrawlImportResult {
  status: 'created' | 'updated' | 'skipped';
  product_id: number;
  sku: string;
  name: string;
  images_saved: number;
  warnings: string[];
}

@Injectable()
export class ProductCrawlerService {
  private readonly logger = new Logger(ProductCrawlerService.name);
  private readonly sources = new Map<string, CrawlerSource>(
    [new RuijieReyeeSource(), new GrandstreamSource()].map((s) => [s.code, s]),
  );
  private readonly listCache = new Map<string, { at: number; items: CrawlListItem[] }>();
  /** url trang sản phẩm → URL ảnh đại diện ('' = trang không có ảnh/không tồn tại) */
  private thumbCache: Map<string, string> | null = null;
  private thumbSaveTimer: NodeJS.Timeout | null = null;

  constructor(
    @InjectRepository(Product) private readonly productRepo: Repository<Product>,
    @InjectRepository(ProductImage) private readonly imageRepo: Repository<ProductImage>,
    @InjectRepository(Category) private readonly categoryRepo: Repository<Category>,
    @InjectRepository(ChildCategory) private readonly childCategoryRepo: Repository<ChildCategory>,
    @InjectRepository(Brand) private readonly brandRepo: Repository<Brand>,
    private readonly productsService: ProductsService,
  ) {}

  /* ─── Nguồn ─── */

  async listSources() {
    const brands = await this.brandRepo.find({ select: ['id', 'name'] });
    return [...this.sources.values()].map((s) => ({
      code: s.code,
      name: s.name,
      home_url: s.homeUrl,
      brand_name: s.brandName,
      /** Thương hiệu trong shop khớp tên hãng — để chọn sẵn ở giao diện */
      suggested_brand_id:
        brands.find((b) => b.name.trim().toLowerCase() === s.brandName.toLowerCase())?.id ??
        brands.find((b) => b.name.toLowerCase().includes(s.brandName.toLowerCase()))?.id ??
        null,
    }));
  }

  private getSource(code: string): CrawlerSource {
    const source = this.sources.get(code);
    if (!source) throw new NotFoundException(`Không hỗ trợ nguồn "${code}"`);
    return source;
  }

  private assertProductUrl(source: CrawlerSource, url: string) {
    if (!source.isProductUrl(url)) {
      throw new BadRequestException(`URL không thuộc trang sản phẩm của ${source.name}`);
    }
  }

  /* ─── Danh sách ─── */

  async list(code: string, refresh = false): Promise<CrawlListRow[]> {
    const source = this.getSource(code);
    const cached = this.listCache.get(code);
    let items: CrawlListItem[];
    if (!refresh && cached && Date.now() - cached.at < LIST_CACHE_MS) {
      items = cached.items;
    } else {
      items = await this.wrapHttp(() =>
        source.listProducts((u) => fetchText(u, (f) => new URL(f).hostname === new URL(source.homeUrl).hostname)),
      );
      this.listCache.set(code, { at: Date.now(), items });
    }

    const byKey = await this.productsByModelKey();
    const thumbs = this.thumbs();
    return items.map((item) => {
      const t = thumbs.get(item.url);
      return {
        ...item,
        existing_product: byKey.get(modelKey(item.model_hint)) ?? null,
        ...(t !== undefined ? { thumbnail: t || null } : {}),
      };
    });
  }

  /* ─── Ảnh đại diện ─── */

  private thumbs(): Map<string, string> {
    if (!this.thumbCache) {
      this.thumbCache = new Map();
      try {
        const raw = JSON.parse(fs.readFileSync(THUMB_CACHE_FILE, 'utf8')) as Record<string, string>;
        for (const [k, v] of Object.entries(raw)) if (typeof v === 'string') this.thumbCache.set(k, v);
      } catch {
        /* chưa có file */
      }
    }
    return this.thumbCache;
  }

  private rememberThumb(url: string, image: string | null | undefined) {
    this.thumbs().set(url, image ?? '');
    // Gộp nhiều lần ghi thành một
    if (this.thumbSaveTimer) return;
    this.thumbSaveTimer = setTimeout(() => {
      this.thumbSaveTimer = null;
      try {
        fs.mkdirSync(path.dirname(THUMB_CACHE_FILE), { recursive: true });
        fs.writeFileSync(THUMB_CACHE_FILE, JSON.stringify(Object.fromEntries(this.thumbs())));
      } catch (e) {
        this.logger.warn(`Không ghi được cache ảnh đại diện: ${(e as Error).message}`);
      }
    }, 2000);
  }

  /** Ảnh đại diện cho các URL (đọc trang sản phẩm nếu chưa có trong bộ nhớ đệm) */
  async thumbnails(code: string, urls: string[]): Promise<Record<string, string | null>> {
    const source = this.getSource(code);
    const unique = [...new Set(urls)].filter((u) => source.isProductUrl(u));
    const out: Record<string, string | null> = {};
    const todo: string[] = [];
    for (const u of unique) {
      const t = this.thumbs().get(u);
      if (t !== undefined) out[u] = t || null;
      else todo.push(u);
    }

    let next = 0;
    const worker = async () => {
      while (next < todo.length) {
        const url = todo[next++];
        try {
          const html = await fetchText(url, (f) => source.isProductUrl(f));
          const img = source.parseProduct(html, url).image_urls[0] ?? null;
          this.rememberThumb(url, img);
          out[url] = img;
        } catch (e) {
          // Trang 404 / không phải trang sản phẩm → nhớ là "không có ảnh"; lỗi mạng thì để lần sau thử lại
          if (!(e instanceof CrawlerHttpError) || /404|không tồn tại/i.test((e as Error).message)) this.rememberThumb(url, null);
          out[url] = null;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(THUMB_CONCURRENCY, todo.length) }, worker));
    return out;
  }

  /* ─── Xem trước 1 sản phẩm ─── */

  async preview(code: string, url: string) {
    const source = this.getSource(code);
    this.assertProductUrl(source, url);
    const crawled = await this.crawl(source, url);
    this.rememberThumb(url, crawled.image_urls[0]);
    const existing = await this.findExisting(crawled.model);
    return {
      ...crawled,
      existing_product: existing ? { id: existing.id, sku: existing.sku, name: existing.name } : null,
    };
  }

  /* ─── Nhập 1 sản phẩm vào shop ─── */

  async importOne(dto: CrawlerImportDto): Promise<CrawlImportResult> {
    const source = this.getSource(dto.source);
    this.assertProductUrl(source, dto.url);
    await this.assertTaxonomy(dto);

    const crawled = await this.crawl(source, dto.url);
    const existing = await this.findExisting(crawled.model);
    const warnings: string[] = [];

    if (existing) {
      if (!dto.update_existing) {
        return { status: 'skipped', product_id: existing.id, sku: existing.sku, name: existing.name, images_saved: 0, warnings };
      }
      // Chỉ cập nhật nội dung từ trang hãng — giữ nguyên giá, tồn kho, danh mục mà quản trị đã nhập
      const description = crawled.description
        ? await this.localizeDescription(source, existing.id, crawled, dto.download_images !== false, warnings)
        : '';
      await this.productsService.update(existing.id, {
        name: crawled.name.slice(0, 255),
        ...(crawled.short_description ? { short_description: crawled.short_description } : {}),
        ...(description ? { description } : {}),
        ...(crawled.specs.length > 0 ? { specs: crawled.specs } : {}),
      });
      const imageCount = await this.imageRepo.count({ where: { product_id: existing.id } });
      const images_saved =
        dto.download_images !== false && imageCount === 0
          ? await this.saveImages(source, existing.id, crawled.image_urls, warnings)
          : 0;
      if (imageCount > 0) warnings.push('Sản phẩm đã có ảnh — giữ nguyên ảnh cũ');
      return { status: 'updated', product_id: existing.id, sku: existing.sku, name: crawled.name, images_saved, warnings };
    }

    const created = await this.productsService.create({
      name: crawled.name.slice(0, 255),
      slug: await this.uniqueSlug(crawled.model),
      sku: crawled.model.slice(0, 100),
      short_description: crawled.short_description || undefined,
      description: crawled.description || undefined,
      price: dto.price ?? 0,
      stock: dto.stock ?? 0,
      category_id: dto.category_id,
      child_category_id: dto.child_category_id ?? null,
      brand_id: dto.brand_id ?? undefined,
      is_active: dto.is_active ?? 0,
      specs: crawled.specs.length > 0 ? crawled.specs : null,
      warranty_months: dto.warranty_months ?? 12,
    });

    const images_saved =
      dto.download_images !== false ? await this.saveImages(source, created.id, crawled.image_urls, warnings) : 0;
    if (crawled.description && dto.download_images !== false && crawled.description_images.length > 0) {
      const description = await this.localizeDescription(source, created.id, crawled, true, warnings);
      await this.productsService.update(created.id, { description });
    }
    if (crawled.specs.length === 0) warnings.push('Trang hãng không có bảng thông số');
    if (!crawled.description) warnings.push('Trang hãng không có phần mô tả tính năng');

    return { status: 'created', product_id: created.id, sku: created.sku, name: created.name, images_saved, warnings };
  }

  /* ─── Helpers ─── */

  /**
   * Tải ảnh trong mô tả về /picture/shop_product_images/<id>/mo-ta/ và thay URL trong HTML.
   * Thư mục mo-ta được làm mới mỗi lần để không dồn ảnh cũ khi cập nhật lại.
   * Ảnh nào lỗi thì giữ URL gốc của hãng. Video không tải về (nặng) — vẫn phát từ CDN của hãng.
   */
  private async localizeDescription(
    source: CrawlerSource,
    productId: number,
    crawled: CrawledProduct,
    download: boolean,
    warnings: string[],
  ): Promise<string> {
    let html = crawled.description;
    if (!download || crawled.description_images.length === 0) return html;

    const dir = path.join(process.cwd(), 'picture', 'shop_product_images', String(productId), DESC_DIR);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });

    let failed = 0;
    for (const url of crawled.description_images) {
      if (!source.isImageUrl(url)) continue;
      try {
        const img = await fetchImage(url);
        if (!source.isImageUrl(img.finalUrl)) throw new CrawlerHttpError(`Ảnh bị chuyển hướng ra ngoài: ${img.finalUrl}`);
        const file = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${img.ext}`;
        fs.writeFileSync(path.join(dir, file), img.data);
        const local = `/picture/shop_product_images/${productId}/${DESC_DIR}/${file}`;
        html = html.split(`"${escapeAttr(url)}"`).join(`"${local}"`);
      } catch (e) {
        failed++;
        this.logger.warn(`Bỏ qua ảnh mô tả ${url}: ${(e as Error).message}`);
      }
    }
    if (failed > 0) warnings.push(`${failed} ảnh mô tả không tải được — giữ liên kết tới trang hãng`);
    if (/<video\b/.test(html)) warnings.push('Mô tả có video — phát trực tiếp từ trang hãng');
    return html;
  }

  private async crawl(source: CrawlerSource, url: string): Promise<CrawledProduct> {
    const html = await this.wrapHttp(() => fetchText(url, (f) => source.isProductUrl(f)));
    try {
      return source.parseProduct(html, url);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
  }

  /** Lỗi mạng/HTTP của trang hãng → 400 kèm thông báo dễ hiểu thay vì 500 */
  private async wrapHttp<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof CrawlerHttpError) throw new BadRequestException(e.message);
      throw e;
    }
  }

  private async productsByModelKey() {
    const rows = await this.productRepo.find({ select: ['id', 'sku', 'name'] });
    const map = new Map<string, { id: number; sku: string; name: string }>();
    for (const r of rows) map.set(modelKey(r.sku), { id: r.id, sku: r.sku, name: r.name });
    return map;
  }

  private async findExisting(model: string) {
    const exact = await this.productRepo.findOne({ where: { sku: model }, select: ['id', 'sku', 'name'] });
    if (exact) return exact;
    return (await this.productsByModelKey()).get(modelKey(model)) ?? null;
  }

  private async uniqueSlug(model: string): Promise<string> {
    const base = slugify(model) || `san-pham-${Date.now()}`;
    let slug = base;
    for (let i = 2; await this.productRepo.exists({ where: { slug } }); i++) slug = `${base}-${i}`;
    return slug;
  }

  private async assertTaxonomy(dto: CrawlerImportDto) {
    if (!(await this.categoryRepo.exists({ where: { id: dto.category_id } }))) {
      throw new BadRequestException('Danh mục không tồn tại');
    }
    if (dto.child_category_id) {
      const child = await this.childCategoryRepo.findOne({ where: { id: dto.child_category_id } });
      if (!child || child.category_id !== dto.category_id) {
        throw new BadRequestException('Danh mục con không thuộc danh mục đã chọn');
      }
    }
    if (dto.brand_id && !(await this.brandRepo.exists({ where: { id: dto.brand_id } }))) {
      throw new BadRequestException('Thương hiệu không tồn tại');
    }
  }

  /** Tải ảnh từ trang hãng về /picture/shop_product_images/<id>/ — lỗi ảnh nào bỏ qua ảnh đó */
  private async saveImages(source: CrawlerSource, productId: number, urls: string[], warnings: string[]) {
    const dir = path.join(process.cwd(), 'picture', 'shop_product_images', String(productId));
    fs.mkdirSync(dir, { recursive: true });

    const rows: ProductImage[] = [];
    for (const url of urls.slice(0, MAX_IMAGES)) {
      if (!source.isImageUrl(url)) continue;
      try {
        const img = await fetchImage(url);
        if (!source.isImageUrl(img.finalUrl)) throw new CrawlerHttpError(`Ảnh bị chuyển hướng ra ngoài: ${img.finalUrl}`);
        const file = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${img.ext}`;
        fs.writeFileSync(path.join(dir, file), img.data);
        rows.push(
          this.imageRepo.create({
            product_id: productId,
            image_url: `/picture/shop_product_images/${productId}/${file}`,
            sort_order: rows.length,
          }),
        );
      } catch (e) {
        this.logger.warn(`Bỏ qua ảnh ${url}: ${(e as Error).message}`);
        warnings.push(`Không tải được ảnh: ${(e as Error).message}`);
      }
    }
    if (urls.length > MAX_IMAGES) warnings.push(`Trang hãng có ${urls.length} ảnh, chỉ lấy ${MAX_IMAGES} ảnh đầu`);
    if (rows.length > 0) await this.imageRepo.save(rows);
    return rows.length;
  }
}
