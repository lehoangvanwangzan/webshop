import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Not, Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { PaginatedResponse } from '@shared/types/pagination.type';
import { MailService } from '@core/mail/mail.service';
import { layout, button, esc, formatVnd } from '@core/mail/mail-templates';
import { SettingsService } from '@features/settings/settings.service';
import { CustomersService } from '@features/customers/customers.service';
import { Order } from '@features/orders/entities/order.entity';
import { OrderDetail } from '@features/orders/entities/order-detail.entity';
import { Product } from '@features/products/entities/product.entity';
import { Shipment } from '@features/shipping/entities/shipment.entity';
import {
  ReturnReason,
  ReturnRequest,
  ReturnItem,
  Refund,
  ReturnStatus,
} from './entities/return.entity';
import {
  CreateReturnDto,
  QueryReturnsDto,
  RefundReturnDto,
} from './dto/return.dto';

/** Khách được yêu cầu đổi trả trong 7 ngày kể từ khi nhận hàng */
export const RETURN_WINDOW_DAYS = 7;

const DEFAULT_REASONS = [
  'Sản phẩm lỗi / không hoạt động',
  'Giao sai sản phẩm',
  'Sản phẩm không đúng mô tả',
  'Hư hỏng khi vận chuyển',
  'Thiếu phụ kiện / quà tặng',
  'Lý do khác',
];

export const RETURN_STATUS_LABELS: Record<ReturnStatus, string> = {
  pending: 'Chờ duyệt',
  approved: 'Đã duyệt — chờ gửi hàng về',
  rejected: 'Bị từ chối',
  received: 'Shop đã nhận hàng',
  refunded: 'Đã hoàn tiền',
};

const REFUND_METHOD_LABELS = {
  original_payment: 'Hoàn về phương thức thanh toán ban đầu',
  bank_transfer: 'Chuyển khoản ngân hàng',
  store_credit: 'Tín dụng mua hàng',
};

@Injectable()
export class ReturnsService implements OnModuleInit {
  private readonly logger = new Logger(ReturnsService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(ReturnReason)
    private readonly reasonRepo: Repository<ReturnReason>,
    @InjectRepository(ReturnRequest)
    private readonly requestRepo: Repository<ReturnRequest>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    private readonly customersService: CustomersService,
    private readonly mail: MailService,
    private readonly settings: SettingsService,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    for (const name of DEFAULT_REASONS) {
      if (!(await this.reasonRepo.exists({ where: { reason_name: name } }))) {
        await this.reasonRepo.save(
          this.reasonRepo.create({ reason_name: name }),
        );
        this.logger.log(`Đã tạo lý do đổi trả "${name}"`);
      }
    }
  }

  findReasons() {
    return this.reasonRepo.find({
      where: { is_active: true },
      order: { id: 'ASC' },
    });
  }

  /* ─── Khách hàng ─── */

  /** Các yêu cầu đổi trả của khách (lọc theo đơn nếu có) + hạn đổi trả của đơn */
  async findMine(userId: number, orderId?: number) {
    const customer = await this.customersService.findOrCreateByUserId(userId);
    const qb = this.baseQuery().where('rr.customer_id = :cid', {
      cid: customer.id,
    });
    if (orderId) qb.andWhere('rr.order_id = :orderId', { orderId });
    const requests = await qb.orderBy('rr.created_at', 'DESC').getMany();

    let eligibility: {
      can_request: boolean;
      deadline: Date | null;
      reason: string | null;
    } | null = null;
    if (orderId) {
      const order = await this.orderRepo.findOne({
        where: { id: orderId, customer_id: customer.id },
      });
      if (order) eligibility = await this.checkEligibility(order);
    }
    return { eligibility, items: requests.map((r) => this.toResponse(r)) };
  }

  async create(userId: number, dto: CreateReturnDto) {
    const customer = await this.customersService.findOrCreateByUserId(userId);
    const order = await this.orderRepo.findOne({
      where: { id: dto.order_id, customer_id: customer.id },
    });
    if (!order)
      throw new NotFoundException(`Đơn hàng #${dto.order_id} không tồn tại`);

    const eligibility = await this.checkEligibility(order);
    if (!eligibility.can_request)
      throw new BadRequestException(eligibility.reason);

    const reason = await this.reasonRepo.findOne({
      where: { id: dto.return_reason_id, is_active: true },
    });
    if (!reason) throw new BadRequestException('Lý do đổi trả không hợp lệ');

    const requestId = await this.dataSource.transaction(async (manager) => {
      const details = await manager
        .getRepository(OrderDetail)
        .find({ where: { order_id: order.id } });
      const detailById = new Map(details.map((d) => [d.id, d]));
      const alreadyRequested = await this.requestedQuantities(order.id);

      const lines = dto.items.map((item) => {
        const detail = detailById.get(item.order_item_id);
        if (!detail)
          throw new BadRequestException('Sản phẩm không thuộc đơn hàng này');
        const remaining =
          detail.quantity - (alreadyRequested.get(detail.id) ?? 0);
        if (item.quantity > remaining) {
          throw new BadRequestException(
            remaining > 0
              ? `Chỉ còn ${remaining} sản phẩm có thể yêu cầu đổi trả cho dòng hàng này`
              : 'Sản phẩm này đã được yêu cầu đổi trả hết số lượng',
          );
        }
        return { detail, item };
      });

      const request = await manager.getRepository(ReturnRequest).save(
        manager.getRepository(ReturnRequest).create({
          order_id: order.id,
          customer_id: customer.id,
          return_reason_id: reason.id,
          notes: dto.notes || null,
        }),
      );
      await manager.getRepository(ReturnItem).save(
        lines.map(({ detail, item }) =>
          manager.getRepository(ReturnItem).create({
            return_request_id: request.id,
            order_item_id: detail.id,
            product_id: detail.product_id,
            quantity: item.quantity,
            condition: item.condition ?? 'used',
            refund_amount: Number(detail.unit_price) * item.quantity,
          }),
        ),
      );
      return request.id;
    });

    const created = await this.findOneOrFail(requestId);
    void this.notifyAdmin(created);
    return this.toResponse(created);
  }

  /* ─── Admin ─── */

  async adminFindAll(query: QueryReturnsDto) {
    const { page = 1, limit = 20, status, order_id } = query;
    const qb = this.baseQuery();
    if (status) qb.andWhere('rr.status = :status', { status });
    if (order_id) qb.andWhere('rr.order_id = :order_id', { order_id });
    const [rows, total] = await qb
      .orderBy('rr.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const result: PaginatedResponse<ReturnType<ReturnsService['toResponse']>> =
      {
        items: rows.map((r) => this.toResponse(r, true)),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    return result;
  }

  async approve(id: number) {
    const request = await this.transition(id, ['pending'], 'approved', {
      approved_date: new Date(),
    });
    void this.notifyCustomer(
      request,
      'Yêu cầu đổi trả của bạn đã được chấp nhận. Vui lòng gửi sản phẩm về cửa hàng theo hướng dẫn của nhân viên.',
    );
    return this.toResponse(request, true);
  }

  async reject(id: number, reason: string) {
    const current = await this.findOneOrFail(id);
    const notes = [current.notes, `[Shop từ chối] ${reason}`]
      .filter(Boolean)
      .join('\n');
    const request = await this.transition(
      id,
      ['pending', 'approved'],
      'rejected',
      { notes },
    );
    void this.notifyCustomer(
      request,
      `Yêu cầu đổi trả của bạn không được chấp nhận. Lý do: ${reason}`,
    );
    return this.toResponse(request, true);
  }

  /** Shop đã nhận hàng trả về → cộng lại tồn kho cho hàng còn bán được (không hư hỏng) */
  async receive(id: number) {
    await this.dataSource.transaction(async (manager) => {
      const request = await manager
        .getRepository(ReturnRequest)
        .findOne({ where: { id }, relations: { items: true } });
      if (!request)
        throw new NotFoundException(`Yêu cầu đổi trả #${id} không tồn tại`);
      if (request.status !== 'approved') {
        throw new BadRequestException(
          `Không thể xác nhận nhận hàng khi yêu cầu đang "${RETURN_STATUS_LABELS[request.status]}"`,
        );
      }
      for (const item of request.items) {
        if (item.condition !== 'damaged') {
          await manager
            .getRepository(Product)
            .increment({ id: item.product_id }, 'stock', item.quantity);
        }
      }
      await manager
        .getRepository(ReturnRequest)
        .update(id, { status: 'received', received_date: new Date() });
    });
    const request = await this.findOneOrFail(id);
    void this.notifyCustomer(
      request,
      'Cửa hàng đã nhận được sản phẩm bạn gửi trả và sẽ sớm hoàn tiền.',
    );
    return this.toResponse(request, true);
  }

  /** Hoàn tiền — nếu toàn bộ sản phẩm của đơn đã được hoàn thì đơn chuyển sang "Đã hoàn tiền" */
  async refund(id: number, dto: RefundReturnDto) {
    await this.dataSource.transaction(async (manager) => {
      const request = await manager
        .getRepository(ReturnRequest)
        .findOne({ where: { id }, relations: { items: true } });
      if (!request)
        throw new NotFoundException(`Yêu cầu đổi trả #${id} không tồn tại`);
      if (!['approved', 'received'].includes(request.status)) {
        throw new BadRequestException(
          `Không thể hoàn tiền khi yêu cầu đang "${RETURN_STATUS_LABELS[request.status]}"`,
        );
      }
      const maxRefund = request.items.reduce(
        (sum, i) => sum + Number(i.refund_amount),
        0,
      );
      if (dto.refund_amount > maxRefund) {
        throw new BadRequestException(
          `Số tiền hoàn tối đa là ${formatVnd(maxRefund)}`,
        );
      }

      const now = new Date();
      await manager.getRepository(Refund).save(
        manager.getRepository(Refund).create({
          return_request_id: id,
          order_id: request.order_id,
          refund_amount: dto.refund_amount,
          refund_method: dto.refund_method,
          transaction_id: dto.transaction_id || null,
          notes: dto.notes || null,
          status: 'completed',
          refund_date: now,
        }),
      );
      await manager
        .getRepository(ReturnRequest)
        .update(id, { status: 'refunded', refunded_date: now });

      // Đơn hoàn toàn bộ → trạng thái "Đã hoàn tiền"
      const details = await manager
        .getRepository(OrderDetail)
        .find({ where: { order_id: request.order_id } });
      const refundedRows: { order_item_id: number; qty: string }[] =
        await manager
          .getRepository(ReturnItem)
          .createQueryBuilder('ri')
          .innerJoin('ri.request', 'rr')
          .select('ri.order_item_id', 'order_item_id')
          .addSelect('SUM(ri.quantity)', 'qty')
          .where('rr.order_id = :orderId AND rr.status = :st', {
            orderId: request.order_id,
            st: 'refunded',
          })
          .groupBy('ri.order_item_id')
          .getRawMany();
      const refundedQty = new Map(
        refundedRows.map((r) => [Number(r.order_item_id), Number(r.qty)]),
      );
      if (details.every((d) => (refundedQty.get(d.id) ?? 0) >= d.quantity)) {
        await manager
          .getRepository(Order)
          .update(request.order_id, { status: 'refunded' });
      }
    });
    const request = await this.findOneOrFail(id);
    void this.notifyCustomer(
      request,
      `Cửa hàng đã hoàn ${formatVnd(dto.refund_amount)} (${REFUND_METHOD_LABELS[dto.refund_method]}) cho yêu cầu đổi trả của bạn.`,
    );
    return this.toResponse(request, true);
  }

  /* ─── Helpers ─── */

  private baseQuery() {
    return this.requestRepo
      .createQueryBuilder('rr')
      .leftJoinAndSelect('rr.reason', 'reason')
      .leftJoinAndSelect('rr.items', 'ri')
      .leftJoinAndSelect('ri.product', 'p')
      .leftJoinAndSelect('rr.refunds', 'rf')
      .leftJoinAndSelect('rr.order', 'o')
      .leftJoinAndSelect('rr.customer', 'c')
      .leftJoinAndSelect('c.user', 'u');
  }

  private findOneOrFail(id: number) {
    return this.baseQuery().where('rr.id = :id', { id }).getOneOrFail();
  }

  private async transition(
    id: number,
    from: ReturnStatus[],
    to: ReturnStatus,
    extra: Partial<ReturnRequest> = {},
  ) {
    const request = await this.requestRepo.findOne({ where: { id } });
    if (!request)
      throw new NotFoundException(`Yêu cầu đổi trả #${id} không tồn tại`);
    if (!from.includes(request.status)) {
      throw new BadRequestException(
        `Không thể chuyển yêu cầu từ "${RETURN_STATUS_LABELS[request.status]}" sang "${RETURN_STATUS_LABELS[to]}"`,
      );
    }
    await this.requestRepo.update(id, { status: to, ...extra });
    return this.findOneOrFail(id);
  }

  /** Số lượng đã yêu cầu đổi trả theo từng dòng đơn (không tính yêu cầu bị từ chối) */
  private async requestedQuantities(orderId: number) {
    const requests = await this.requestRepo.find({
      where: { order_id: orderId, status: Not('rejected') },
      relations: { items: true },
    });
    const map = new Map<number, number>();
    for (const r of requests)
      for (const i of r.items)
        map.set(i.order_item_id, (map.get(i.order_item_id) ?? 0) + i.quantity);
    return map;
  }

  private async checkEligibility(order: Order) {
    if (order.status !== 'delivered') {
      return {
        can_request: false,
        deadline: null,
        reason: 'Chỉ đơn hàng đã giao thành công mới được yêu cầu đổi trả',
      };
    }
    const shipment = await this.dataSource.getRepository(Shipment).findOne({
      where: { order_id: order.id, status: 'delivered' },
      order: { id: 'DESC' },
    });
    const deliveredAt =
      shipment?.actual_delivery_date ?? order.paid_at ?? order.updated_at;
    const deadline = new Date(
      deliveredAt.getTime() + RETURN_WINDOW_DAYS * 86_400_000,
    );
    if (deadline < new Date()) {
      return {
        can_request: false,
        deadline,
        reason: `Đã quá ${RETURN_WINDOW_DAYS} ngày kể từ khi nhận hàng`,
      };
    }

    const details = await this.dataSource
      .getRepository(OrderDetail)
      .find({ where: { order_id: order.id } });
    const requested = await this.requestedQuantities(order.id);
    if (details.every((d) => (requested.get(d.id) ?? 0) >= d.quantity)) {
      return {
        can_request: false,
        deadline,
        reason: 'Tất cả sản phẩm của đơn đã được yêu cầu đổi trả',
      };
    }
    return { can_request: true, deadline, reason: null };
  }

  private toResponse(r: ReturnRequest, withCustomer = false) {
    return {
      id: r.id,
      order_id: r.order_id,
      order_number: r.order?.order_number ?? null,
      status: r.status,
      status_label: RETURN_STATUS_LABELS[r.status],
      reason: r.reason?.reason_name ?? null,
      notes: r.notes,
      requested_date: r.requested_date,
      approved_date: r.approved_date,
      received_date: r.received_date,
      refunded_date: r.refunded_date,
      total_refundable: (r.items ?? []).reduce(
        (sum, i) => sum + Number(i.refund_amount),
        0,
      ),
      items: (r.items ?? []).map((i) => ({
        id: i.id,
        order_item_id: i.order_item_id,
        product_id: i.product_id,
        product_name: i.product?.name ?? `Sản phẩm #${i.product_id}`,
        quantity: i.quantity,
        condition: i.condition,
        refund_amount: Number(i.refund_amount),
      })),
      refund: r.refunds?.[0]
        ? {
            amount: Number(r.refunds[0].refund_amount),
            method: r.refunds[0].refund_method,
            method_label: REFUND_METHOD_LABELS[r.refunds[0].refund_method],
            transaction_id: r.refunds[0].transaction_id,
            date: r.refunds[0].refund_date,
          }
        : null,
      ...(withCustomer && {
        customer: r.customer?.user
          ? {
              full_name: r.customer.user.full_name,
              email: r.customer.user.email,
              phone: r.customer.user.phone,
            }
          : null,
      }),
    };
  }

  private async notifyCustomer(r: ReturnRequest, messageText: string) {
    const s = await this.settings.getAll();
    const email = r.customer?.user?.email;
    if (!s.notify_order_email || !email) return;
    const frontendUrl = this.config
      .get<string>('FRONTEND_URL', 'http://localhost:5173')
      .replace(/\/$/, '');
    this.mail.sendInBackground({
      to: email,
      subject: `[${s.store_name}] Đổi trả đơn ${r.order?.order_number ?? `#${r.order_id}`}: ${RETURN_STATUS_LABELS[r.status]}`,
      html: layout(
        s,
        `Yêu cầu đổi trả — ${RETURN_STATUS_LABELS[r.status]}`,
        `<p>Xin chào ${esc(r.customer?.user?.full_name)},</p><p>${esc(messageText)}</p>
         ${button(`${frontendUrl}/orders/${r.order_id}`, 'Xem đơn hàng')}`,
      ),
    });
  }

  private async notifyAdmin(r: ReturnRequest) {
    const s = await this.settings.getAll();
    if (!s.admin_notify_email) return;
    const frontendUrl = this.config
      .get<string>('FRONTEND_URL', 'http://localhost:5173')
      .replace(/\/$/, '');
    const lines = r.items
      .map((i) => `<li>${esc(i.product?.name)} × ${i.quantity}</li>`)
      .join('');
    this.mail.sendInBackground({
      to: s.admin_notify_email,
      subject: `[${s.store_name}] Yêu cầu đổi trả mới — đơn ${r.order?.order_number}`,
      html: layout(
        s,
        'Có yêu cầu đổi trả mới',
        `<p>Khách <b>${esc(r.customer?.user?.full_name)}</b> yêu cầu đổi trả đơn <b>${esc(r.order?.order_number)}</b>.</p>
         <p>Lý do: ${esc(r.reason?.reason_name)}</p><ul>${lines}</ul>
         ${r.notes ? `<p>Ghi chú: ${esc(r.notes)}</p>` : ''}
         ${button(`${frontendUrl}/admin/returns`, 'Xử lý yêu cầu')}`,
      ),
    });
  }
}
