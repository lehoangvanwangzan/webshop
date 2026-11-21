import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { EntityManager, In, Repository } from 'typeorm';
import { randomBytes } from 'crypto';
import { Quote, QuoteStatus } from './entities/quote.entity';
import { QuoteItem } from './entities/quote-item.entity';
import { Product } from '@features/products/entities/product.entity';
import { effectivePrice } from '@features/products/utils/product-price';
import { CustomersService } from '@features/customers/customers.service';
import { SettingsService } from '@features/settings/settings.service';
import { User } from '@features/users/entities/user.entity';
import { MailService } from '@core/mail/mail.service';
import { layout, button, esc, formatVnd } from '@core/mail/mail-templates';
import { PaginatedResponse } from '@shared/types/pagination.type';
import { CreateQuoteDto, QueryQuotesDto, SendQuoteDto } from './dto/quote.dto';

export const QUOTE_STATUS_LABELS: Record<QuoteStatus, string> = {
  pending: 'Chờ báo giá',
  quoted: 'Đã báo giá',
  ordered: 'Đã đặt hàng',
  rejected: 'Từ chối',
};

/** VD: BG261121-K3F9QZ */
const generateQuoteNumber = () => {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rand = Array.from(
    { length: 6 },
    () => chars[Math.floor(Math.random() * chars.length)],
  ).join('');
  return `BG${ymd}-${rand}`;
};

/** YYYY-MM-DD theo giờ máy chủ */
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Báo giá hết hiệu lực khi đã qua ngày valid_until (vẫn dùng được trong ngày valid_until) */
const isExpired = (q: Quote) =>
  q.status === 'quoted' &&
  !!q.valid_until &&
  String(q.valid_until).slice(0, 10) < today();

@Injectable()
export class QuotesService {
  constructor(
    @InjectRepository(Quote) private readonly quoteRepo: Repository<Quote>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    private readonly customersService: CustomersService,
    private readonly settings: SettingsService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  /* ─── Khách ─── */

  async create(user: User | null, dto: CreateQuoteDto) {
    // Gộp dòng trùng sản phẩm
    const merged = new Map<number, { quantity: number; note?: string }>();
    for (const i of dto.items) {
      const prev = merged.get(i.product_id);
      merged.set(i.product_id, {
        quantity: (prev?.quantity ?? 0) + i.quantity,
        note: i.note?.trim() || prev?.note,
      });
    }
    const products = await this.productRepo.find({
      where: { id: In([...merged.keys()]) },
    });
    if (products.length !== merged.size || products.some((p) => !p.is_active)) {
      throw new BadRequestException(
        'Có sản phẩm không tồn tại hoặc đã ngừng bán, vui lòng tải lại trang',
      );
    }

    const customer = user
      ? await this.customersService.findOrCreateByUserId(user.id)
      : null;
    const saved = await this.quoteRepo.save(
      this.quoteRepo.create({
        quote_number: generateQuoteNumber(),
        access_token: randomBytes(24).toString('hex'),
        customer_id: customer?.id ?? null,
        status: 'pending',
        contact_name: dto.contact_name,
        email: dto.email.toLowerCase(),
        phone: dto.phone,
        company_name: dto.company_name || null,
        tax_code: dto.tax_code || null,
        note: dto.note || null,
        subtotal: 0,
        items: [...merged].map(([product_id, v]) =>
          Object.assign(new QuoteItem(), {
            product_id,
            quantity: v.quantity,
            note: v.note || null,
            unit_price: null,
          }),
        ),
      }),
    );
    const full = await this.findFull({ id: saved.id });
    void this.notifyAdminNewQuote(full);
    return this.toResponse(full, true);
  }

  async findMine(userId: number) {
    const customer = await this.customersService.findOrCreateByUserId(userId);
    const quotes = await this.quoteRepo.find({
      where: { customer_id: customer.id },
      relations: { items: true },
      order: { id: 'DESC' },
      take: 100,
    });
    return quotes.map((q) => ({
      quote_number: q.quote_number,
      access_token: q.access_token,
      status: isExpired(q) ? 'expired' : q.status,
      status_label: isExpired(q)
        ? 'Hết hiệu lực'
        : QUOTE_STATUS_LABELS[q.status],
      item_count: q.items.length,
      subtotal:
        q.status === 'pending' || q.status === 'rejected'
          ? null
          : Number(q.subtotal),
      valid_until: q.valid_until,
      order_id: q.order_id,
      created_at: q.created_at,
    }));
  }

  async findByToken(token: string) {
    if (!/^[a-f0-9]{48}$/.test(token))
      throw new NotFoundException('Không tìm thấy báo giá');
    return this.toResponse(await this.findFull({ access_token: token }), true);
  }

  /* ─── Admin ─── */

  async findAllAdmin(
    query: QueryQuotesDto,
  ): Promise<PaginatedResponse<unknown>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const qb = this.quoteRepo
      .createQueryBuilder('q')
      .loadRelationCountAndMap('q.item_count', 'q.items')
      .orderBy('q.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (query.status)
      qb.andWhere('q.status = :status', { status: query.status });
    if (query.search?.trim()) {
      qb.andWhere(
        '(q.quote_number LIKE :s OR q.contact_name LIKE :s OR q.company_name LIKE :s OR q.email LIKE :s OR q.phone LIKE :s)',
        { s: `%${query.search.trim()}%` },
      );
    }
    const [rows, total] = await qb.getManyAndCount();
    return {
      items: rows.map((q) => ({
        id: q.id,
        quote_number: q.quote_number,
        status: q.status,
        status_label: isExpired(q)
          ? 'Hết hiệu lực'
          : QUOTE_STATUS_LABELS[q.status],
        is_expired: isExpired(q),
        contact_name: q.contact_name,
        company_name: q.company_name,
        email: q.email,
        phone: q.phone,
        item_count: (q as Quote & { item_count: number }).item_count,
        subtotal: Number(q.subtotal),
        valid_until: q.valid_until,
        order_id: q.order_id,
        created_at: q.created_at,
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOneAdmin(id: number) {
    return this.toResponse(await this.findFull({ id }), false);
  }

  /** Admin nhập đơn giá từng dòng → gửi báo giá cho khách (gửi lại được khi chưa đặt hàng) */
  async send(id: number, dto: SendQuoteDto) {
    const quote = await this.findFull({ id });
    if (quote.status === 'ordered')
      throw new BadRequestException('Báo giá đã được đặt hàng, không sửa được');
    const validUntil = dto.valid_until.slice(0, 10);
    if (validUntil < today())
      throw new BadRequestException('Ngày hiệu lực phải từ hôm nay trở đi');

    const priceMap = new Map(dto.prices.map((p) => [p.item_id, p.unit_price]));
    for (const item of quote.items) {
      const price = priceMap.get(item.id);
      if (price == null) {
        throw new BadRequestException(
          `Chưa nhập đơn giá cho "${item.product?.name ?? item.product_id}"`,
        );
      }
      item.unit_price = Math.round(price);
    }
    const subtotal = quote.items.reduce(
      (s, i) => s + Number(i.unit_price) * i.quantity,
      0,
    );

    await this.quoteRepo.manager.transaction(async (m) => {
      for (const item of quote.items) {
        await m
          .getRepository(QuoteItem)
          .update(item.id, { unit_price: item.unit_price });
      }
      await m.getRepository(Quote).update(quote.id, {
        status: 'quoted',
        subtotal,
        valid_until: validUntil,
        admin_note: dto.admin_note?.trim() || null,
        quoted_at: new Date(),
      });
    });

    const updated = await this.findFull({ id });
    void this.notifyCustomerQuoted(updated);
    return this.toResponse(updated, false);
  }

  async reject(id: number, reason?: string) {
    const quote = await this.findFull({ id });
    if (quote.status === 'ordered')
      throw new BadRequestException('Báo giá đã được đặt hàng');
    await this.quoteRepo.update(id, {
      status: 'rejected',
      admin_note: reason?.trim() || quote.admin_note,
    });
    return this.findOneAdmin(id);
  }

  /* ─── Dùng cho đặt hàng ─── */

  /**
   * Báo giá đặt được hàng: đã báo giá, còn hiệu lực, thuộc về khách này (hoặc gửi khi chưa đăng nhập).
   * Truyền manager để khoá dòng trong transaction tạo đơn (chống đặt 2 lần).
   */
  async getOrderable(
    token: string,
    customerId: number,
    manager?: EntityManager,
  ) {
    const m = manager ?? this.quoteRepo.manager;
    const qb = m
      .getRepository(Quote)
      .createQueryBuilder('q')
      .where('q.access_token = :token', { token });
    if (manager) qb.setLock('pessimistic_write');
    const quote = await qb.getOne();
    if (!quote) throw new NotFoundException('Không tìm thấy báo giá');
    if (quote.customer_id && quote.customer_id !== customerId) {
      throw new ForbiddenException('Báo giá này thuộc về tài khoản khác');
    }
    if (quote.status === 'ordered')
      throw new BadRequestException('Báo giá này đã được đặt hàng');
    if (quote.status !== 'quoted')
      throw new BadRequestException('Báo giá chưa sẵn sàng để đặt hàng');
    if (isExpired(quote))
      throw new BadRequestException(
        'Báo giá đã hết hiệu lực, vui lòng gửi yêu cầu mới',
      );
    quote.items = await m.getRepository(QuoteItem).find({
      where: { quote_id: quote.id },
      relations: { product: { images: true } },
      order: { id: 'ASC' },
    });
    return quote;
  }

  async markOrdered(
    manager: EntityManager,
    quoteId: number,
    orderId: number,
    customerId: number,
  ) {
    await manager.getRepository(Quote).update(quoteId, {
      status: 'ordered',
      order_id: orderId,
      customer_id: customerId,
    });
  }

  /* ─── Nội bộ ─── */

  private async findFull(where: { id?: number; access_token?: string }) {
    const quote = await this.quoteRepo.findOne({
      where,
      relations: { items: { product: { images: true } } },
      order: { items: { id: 'ASC' } },
    });
    if (!quote) throw new NotFoundException('Không tìm thấy báo giá');
    return quote;
  }

  /** forCustomer: ẩn đơn giá khi chưa báo giá / bị từ chối, không lộ id nội bộ & tồn kho */
  private toResponse(q: Quote, forCustomer: boolean) {
    const expired = isExpired(q);
    const showPrice =
      !forCustomer || q.status === 'quoted' || q.status === 'ordered';
    return {
      id: forCustomer ? undefined : q.id,
      quote_number: q.quote_number,
      access_token: q.access_token,
      status: expired ? 'expired' : q.status,
      status_label: expired ? 'Hết hiệu lực' : QUOTE_STATUS_LABELS[q.status],
      contact_name: q.contact_name,
      company_name: q.company_name,
      tax_code: q.tax_code,
      email: q.email,
      phone: q.phone,
      note: q.note,
      admin_note: q.admin_note,
      subtotal: showPrice ? Number(q.subtotal) : null,
      valid_until: q.valid_until,
      quoted_at: q.quoted_at,
      order_id: q.order_id,
      created_at: q.created_at,
      items: q.items.map((i) => {
        const p = i.product;
        const priced = showPrice && i.unit_price != null;
        return {
          id: i.id,
          product_id: i.product_id,
          quantity: i.quantity,
          note: i.note,
          unit_price: priced ? Number(i.unit_price) : null,
          line_total: priced ? Number(i.unit_price) * i.quantity : null,
          product: p
            ? {
                id: p.id,
                name: p.name,
                slug: p.slug,
                sku: p.sku,
                image_url: p.images?.[0]?.image_url ?? null,
                warranty_months: p.warranty_months,
                /** Giá niêm yết & tồn kho hiện tại — admin tham khảo khi báo giá */
                list_price: forCustomer ? undefined : effectivePrice(p),
                stock: forCustomer ? undefined : p.stock,
              }
            : null,
        };
      }),
    };
  }

  private frontendUrl() {
    return this.config
      .get<string>('FRONTEND_URL', 'http://localhost:5173')
      .replace(/\/$/, '');
  }

  private itemsTable(q: Quote, withPrice: boolean) {
    const td = 'padding:8px;border-bottom:1px solid #e5e7eb';
    const rows = q.items
      .map(
        (i) => `<tr>
          <td style="${td}">${esc(i.product?.name)}<br><span style="color:#6b7280;font-size:12px">${esc(i.product?.sku)}</span></td>
          <td style="${td};text-align:center">${i.quantity}</td>
          ${withPrice ? `<td style="${td};text-align:right">${formatVnd(Number(i.unit_price))}</td><td style="${td};text-align:right">${formatVnd(Number(i.unit_price) * i.quantity)}</td>` : ''}
        </tr>`,
      )
      .join('');
    const head = withPrice
      ? '<th style="padding:8px;text-align:right">Đơn giá</th><th style="padding:8px;text-align:right">Thành tiền</th>'
      : '';
    const foot = withPrice
      ? `<tr><td colspan="3" style="padding:8px;text-align:right;font-weight:bold">Tạm tính (chưa gồm phí vận chuyển)</td><td style="padding:8px;text-align:right;font-weight:bold">${formatVnd(Number(q.subtotal))}</td></tr>`
      : '';
    return `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:14px;margin:16px 0">
      <tr style="background:#f9fafb"><th style="padding:8px;text-align:left">Sản phẩm</th><th style="padding:8px">SL</th>${head}</tr>
      ${rows}${foot}
    </table>`;
  }

  private async notifyAdminNewQuote(q: Quote) {
    const s = await this.settings.getAll();
    if (!s.admin_notify_email) return;
    this.mail.sendInBackground({
      to: s.admin_notify_email,
      subject: `[${s.store_name}] Yêu cầu báo giá ${q.quote_number} — ${q.company_name || q.contact_name}`,
      html: layout(
        s,
        'Có yêu cầu báo giá mới',
        `<p><b>${esc(q.contact_name)}</b>${q.company_name ? ` — ${esc(q.company_name)}` : ''}<br>${esc(q.email)} · ${esc(q.phone)}</p>
         ${q.note ? `<p style="white-space:pre-line">${esc(q.note)}</p>` : ''}
         ${this.itemsTable(q, false)}
         ${button(`${this.frontendUrl()}/admin/quotes`, 'Lập báo giá')}`,
      ),
    });
  }

  private async notifyCustomerQuoted(q: Quote) {
    const s = await this.settings.getAll();
    const validUntil = q.valid_until
      ? new Date(
          `${String(q.valid_until).slice(0, 10)}T00:00:00`,
        ).toLocaleDateString('vi-VN')
      : '';
    this.mail.sendInBackground({
      to: q.email,
      subject: `[${s.store_name}] Báo giá ${q.quote_number}`,
      html: layout(
        s,
        `Báo giá ${q.quote_number}`,
        `<p>Xin chào ${esc(q.contact_name)},</p>
         <p>Cảm ơn bạn đã quan tâm. Cửa hàng gửi báo giá cho yêu cầu của bạn${validUntil ? `, có hiệu lực đến hết ngày <b>${validUntil}</b>` : ''}.</p>
         ${this.itemsTable(q, true)}
         ${q.admin_note ? `<p style="white-space:pre-line">${esc(q.admin_note)}</p>` : ''}
         ${button(`${this.frontendUrl()}/quotes/view/${q.access_token}`, 'Xem báo giá & đặt hàng')}`,
      ),
    });
  }
}
