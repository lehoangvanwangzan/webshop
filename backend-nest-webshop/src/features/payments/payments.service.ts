import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { PaymentMethod } from './entities/payment-method.entity';
import { Transaction } from './entities/transaction.entity';
import { Order } from '@features/orders/entities/order.entity';
import { VnpayService, vnpayMessage } from './vnpay.service';

/** Các phương thức thanh toán mặc định — tự tạo khi khởi động nếu DB chưa có */
const DEFAULT_PAYMENT_METHODS = [
  { method_code: 'cod', method_name: 'Thanh toán khi nhận hàng (COD)', is_active: true },
  // Tắt sẵn — admin bật trong Cài đặt sau khi đã điền VNP_* vào .env
  { method_code: 'vnpay', method_name: 'Thanh toán online qua VNPay (ATM / Visa / QR)', provider: 'VNPay', is_active: false },
];

/** Phương thức cần cấu hình cổng thanh toán trong .env mới dùng được */
const ONLINE_METHODS = ['vnpay'];

export interface OnlinePaymentResult {
  status: 'success' | 'failed' | 'invalid';
  message: string;
  order_id: number | null;
  order_number: string | null;
}

@Injectable()
export class PaymentsService implements OnModuleInit {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectRepository(PaymentMethod)
    private readonly paymentMethodRepository: Repository<PaymentMethod>,
    private readonly dataSource: DataSource,
    private readonly vnpay: VnpayService,
  ) {}

  async onModuleInit() {
    for (const method of DEFAULT_PAYMENT_METHODS) {
      const exists = await this.paymentMethodRepository.exists({
        where: { method_code: method.method_code },
      });
      if (!exists) {
        await this.paymentMethodRepository.save(this.paymentMethodRepository.create(method));
        this.logger.log(`Đã tạo phương thức thanh toán "${method.method_code}"`);
      }
    }
  }

  async findAll() {
    const methods = await this.paymentMethodRepository.find({ order: { id: 'ASC' } });
    return methods.map((m) => ({ ...m, is_configured: this.isConfigured(m.method_code) }));
  }

  private isConfigured(code: string) {
    return code === 'vnpay' ? this.vnpay.isConfigured : !ONLINE_METHODS.includes(code);
  }

  /** Bật / tắt phương thức thanh toán — luôn phải còn ít nhất 1 phương thức đang bật */
  async setActive(id: number, isActive: boolean) {
    const method = await this.paymentMethodRepository.findOne({ where: { id } });
    if (!method) throw new NotFoundException(`Phương thức thanh toán #${id} không tồn tại`);
    if (isActive && !this.isConfigured(method.method_code)) {
      throw new BadRequestException(
        `Chưa cấu hình ${method.method_name}. Điền VNP_TMN_CODE và VNP_HASH_SECRET vào file .env của backend rồi khởi động lại.`,
      );
    }
    if (!isActive && method.is_active) {
      const activeCount = await this.paymentMethodRepository.count({ where: { is_active: true } });
      if (activeCount <= 1) {
        throw new BadRequestException('Phải giữ ít nhất một phương thức thanh toán đang bật');
      }
    }
    await this.paymentMethodRepository.update(id, { is_active: isActive });
    return this.findAll();
  }

  /** Phương thức hiển thị ở trang thanh toán (bỏ qua cổng online chưa cấu hình .env) */
  async findActive() {
    const methods = await this.paymentMethodRepository.find({ where: { is_active: true }, order: { id: 'ASC' } });
    return methods.filter((m) => this.isConfigured(m.method_code));
  }

  async findActiveByCode(code: string) {
    const method = await this.paymentMethodRepository.findOne({ where: { method_code: code, is_active: true } });
    return method && this.isConfigured(method.method_code) ? method : null;
  }

  /* ─── Thanh toán online (VNPay) ─── */

  /**
   * Tạo link thanh toán VNPay cho đơn đang chờ thanh toán.
   * Mỗi lần tạo link dùng mã tham chiếu (TxnRef) mới, lưu vào giao dịch pending của đơn.
   */
  async createVnpayUrl(order: Pick<Order, 'id' | 'order_number' | 'total_amount'>, ipAddr: string) {
    const repo = this.dataSource.getRepository(Transaction);
    const tx = await repo.findOne({
      where: { order_id: order.id, transaction_type: 'payment' },
      order: { id: 'DESC' },
    });
    if (!tx || tx.status === 'success') throw new BadRequestException('Đơn hàng đã được thanh toán');
    if (tx.status === 'cancelled') throw new BadRequestException('Đơn hàng đã bị huỷ');

    const txnRef = `${order.order_number.replace(/[^A-Za-z0-9]/g, '')}${Date.now().toString().slice(-6)}`;
    await repo.update(tx.id, { reference_number: txnRef, status: 'pending', error_message: null });
    return this.vnpay.createPaymentUrl({
      txnRef,
      amount: Number(order.total_amount),
      orderInfo: `Thanh toan don hang ${order.order_number}`,
      ipAddr,
    });
  }

  /**
   * Xử lý kết quả VNPay gửi về (trang return của khách hoặc IPN từ server VNPay).
   * Idempotent: gọi nhiều lần với cùng kết quả không ghi nhận trùng.
   */
  async handleVnpayResult(query: Record<string, string>): Promise<OnlinePaymentResult & { rspCode: string }> {
    if (!this.vnpay.isConfigured) {
      return { status: 'invalid', message: 'Chưa cấu hình VNPay', order_id: null, order_number: null, rspCode: '99' };
    }
    const result = this.vnpay.verify(query);
    if (!result.valid) {
      return { status: 'invalid', message: 'Chữ ký không hợp lệ', order_id: null, order_number: null, rspCode: '97' };
    }

    return this.dataSource.transaction(async (manager) => {
      const tx = await manager
        .getRepository(Transaction)
        .createQueryBuilder('t')
        .setLock('pessimistic_write')
        .where('t.reference_number = :ref', { ref: result.txnRef })
        .getOne();
      if (!tx) {
        return { status: 'invalid' as const, message: 'Không tìm thấy giao dịch', order_id: null, order_number: null, rspCode: '01' };
      }
      const order = await manager.getRepository(Order).findOneByOrFail({ id: tx.order_id });
      const base = { order_id: order.id, order_number: order.order_number };

      if (Math.round(Number(tx.transaction_amount)) !== Math.round(result.amount)) {
        return { ...base, status: 'invalid' as const, message: 'Số tiền không khớp', rspCode: '04' };
      }
      if (tx.status === 'success') {
        return { ...base, status: 'success' as const, message: 'Đơn hàng đã được thanh toán', rspCode: '02' };
      }
      if (tx.status === 'cancelled') {
        return { ...base, status: 'failed' as const, message: 'Đơn hàng đã bị huỷ', rspCode: '02' };
      }

      await manager.getRepository(Transaction).update(tx.id, {
        status: result.success ? 'success' : 'failed',
        provider_transaction_id: result.transactionNo,
        response_code: result.responseCode,
        authorization_code: result.bankCode,
        error_message: result.success ? null : vnpayMessage(result.responseCode),
        transaction_date: new Date(),
      });
      if (result.success) {
        await manager.getRepository(Order).update(order.id, { paid_at: new Date() });
      }
      return {
        ...base,
        status: result.success ? ('success' as const) : ('failed' as const),
        message: vnpayMessage(result.responseCode),
        rspCode: '00',
      };
    });
  }

  /** Tạo giao dịch thanh toán 'pending' cho đơn mới (chạy trong transaction của đơn hàng) */
  createPendingPayment(
    manager: EntityManager,
    data: { orderId: number; customerId: number; paymentMethodId: number; amount: number },
  ) {
    const repo = manager.getRepository(Transaction);
    return repo.save(
      repo.create({
        order_id: data.orderId,
        customer_id: data.customerId,
        payment_method_id: data.paymentMethodId,
        transaction_amount: data.amount,
        transaction_type: 'payment',
        status: 'pending',
      }),
    );
  }

  /** Đơn giao thành công (COD đã thu tiền) → giao dịch pending thành success */
  markPaid(manager: EntityManager, orderId: number) {
    return manager
      .getRepository(Transaction)
      .update(
        { order_id: orderId, transaction_type: 'payment', status: 'pending' },
        { status: 'success', transaction_date: new Date() },
      );
  }

  /** Đơn bị huỷ → huỷ các giao dịch chưa hoàn tất */
  cancelPending(manager: EntityManager, orderId: number) {
    return manager
      .getRepository(Transaction)
      .update(
        { order_id: orderId, transaction_type: 'payment', status: 'pending' },
        { status: 'cancelled' },
      );
  }
}
