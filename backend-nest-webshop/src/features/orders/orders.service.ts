import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository, SelectQueryBuilder } from 'typeorm';
import { Order, OrderStatus } from './entities/order.entity';
import { OrderDetail } from './entities/order-detail.entity';
import { Cart } from '@features/cart/entities/cart.entity';
import { CartItem } from '@features/cart/entities/cart-item.entity';
import { CartService } from '@features/cart/cart.service';
import { Product } from '@features/products/entities/product.entity';
import { effectivePrice } from '@features/products/utils/product-price';
import { Customer } from '@features/customers/entities/customer.entity';
import { CustomersService } from '@features/customers/customers.service';
import { User } from '@features/users/entities/user.entity';
import { PaymentsService } from '@features/payments/payments.service';
import { PaginatedResponse } from '@shared/types/pagination.type';
import { CreateOrderDto } from './dto/create-order.dto';
import { QueryOrdersDto } from './dto/query-orders.dto';
import {
  ADMIN_STATUS_TRANSITIONS,
  CUSTOMER_CANCELLABLE_STATUSES,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
} from './orders.constants';
import { SettingsService } from '@features/settings/settings.service';
import { CouponsService, describeCoupon } from '@features/coupons/coupons.service';
import { OrderNotificationsService } from './order-notifications.service';
import { ShippingService } from '@features/shipping/shipping.service';
import { WarrantyService } from '@features/warranty/warranty.service';
import { QuotesService } from '@features/quotes/quotes.service';

/** Lưu trong cột shipping_address dạng JSON */
export interface ShippingAddress {
  full_name: string;
  phone: string;
  address: string;
  ward?: string;
  district?: string;
  city: string;
}

/** Thông tin xuất hoá đơn VAT — lưu JSON trong cột billing_address */
export interface InvoiceInfo {
  company_name: string;
  tax_code: string;
  company_address: string;
  email: string;
}

const parseInvoice = (raw: string | null): InvoiceInfo | null => {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as InvoiceInfo;
    return v?.tax_code ? v : null;
  } catch {
    return null;
  }
};

const parseAddress = (raw: string): ShippingAddress | null => {
  try {
    return JSON.parse(raw) as ShippingAddress;
  } catch {
    return null; // dữ liệu cũ dạng text thường
  }
};

/** VD: WS261006-K3F9QZ */
const generateOrderNumber = () => {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rand = Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `WS${ymd}-${rand}`;
};

@Injectable()
export class OrdersService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    @InjectRepository(Customer)
    private readonly customerRepository: Repository<Customer>,
    private readonly customersService: CustomersService,
    private readonly cartService: CartService,
    private readonly paymentsService: PaymentsService,
    private readonly settingsService: SettingsService,
    private readonly couponsService: CouponsService,
    private readonly notifications: OrderNotificationsService,
    private readonly shippingService: ShippingService,
    private readonly warrantyService: WarrantyService,
    private readonly quotesService: QuotesService,
  ) {}

  /* ─── Khách hàng ─── */

  /**
   * Dữ liệu cho trang Checkout: giỏ hàng, phí ship, địa chỉ điền sẵn, phương thức thanh toán.
   * couponCode: mã khách vừa nhập — mã không hợp lệ không ném lỗi mà trả về coupon_error để hiển thị.
   */
  async getCheckoutPreview(user: User, couponCode?: string, quoteToken?: string) {
    const [customer, paymentMethods] = await Promise.all([
      this.customersService.findOrCreateByUserId(user.id),
      this.paymentsService.findActive(),
    ]);
    // Đặt theo báo giá: "giỏ" dựng từ các dòng báo giá với đơn giá đã chốt, không dùng mã giảm giá
    const quote = quoteToken?.trim()
      ? await this.quotesService.getOrderable(quoteToken.trim(), customer.id)
      : null;
    const cart = quote ? this.quoteToCart(quote) : await this.cartService.getCart(user.id);
    if (quote) couponCode = undefined;
    // Điền sẵn thông tin hoá đơn từ đơn gần nhất có xuất hoá đơn
    const lastInvoiceOrder = await this.orderRepository
      .createQueryBuilder('o')
      .select(['o.id', 'o.billing_address'])
      .where('o.customer_id = :cid AND o.billing_address IS NOT NULL', { cid: customer.id })
      .orderBy('o.id', 'DESC')
      .getOne();
    const [shippingFee, freeShippingThreshold] = await Promise.all([
      this.settingsService.calcShippingFee(cart.total_amount),
      this.settingsService.get('free_shipping_threshold'),
    ]);

    let coupon: { code: string; description: string; discount: number } | null = null;
    let couponError: string | null = null;
    if (couponCode?.trim()) {
      try {
        const applied = await this.couponsService.apply(couponCode, cart.total_amount);
        coupon = {
          code: applied.coupon.coupon_code,
          description: describeCoupon(applied.coupon),
          discount: applied.discount,
        };
      } catch (err) {
        couponError = err instanceof BadRequestException ? err.message : 'Không áp dụng được mã giảm giá';
      }
    }
    const discount = coupon?.discount ?? 0;

    return {
      cart,
      subtotal: cart.total_amount,
      shipping_fee: shippingFee,
      discount_amount: discount,
      total_amount: cart.total_amount - discount + shippingFee,
      free_shipping_threshold: freeShippingThreshold,
      coupon,
      coupon_error: couponError,
      address: {
        full_name: user.full_name,
        phone: user.phone ?? '',
        address: customer.address ?? '',
        ward: customer.ward ?? '',
        district: customer.district ?? '',
        city: customer.city ?? '',
      },
      payment_methods: paymentMethods.map((m) => ({ code: m.method_code, name: m.method_name })),
      last_invoice: parseInvoice(lastInvoiceOrder?.billing_address ?? null),
      quote: quote
        ? {
            quote_number: quote.quote_number,
            valid_until: quote.valid_until,
            company_name: quote.company_name,
            tax_code: quote.tax_code,
          }
        : null,
    };
  }

  /** Báo giá → cùng cấu trúc với giỏ hàng để trang Checkout hiển thị như bình thường */
  private quoteToCart(quote: Awaited<ReturnType<QuotesService['getOrderable']>>) {
    let totalItems = 0;
    let totalAmount = 0;
    const items = quote.items.map((i) => {
      const p = i.product;
      const unitPrice = Number(i.unit_price);
      const isAvailable = !!p?.is_active && p.stock >= i.quantity;
      const lineTotal = unitPrice * i.quantity;
      if (isAvailable) {
        totalItems += i.quantity;
        totalAmount += lineTotal;
      }
      return {
        id: i.id,
        product_id: i.product_id,
        quantity: i.quantity,
        unit_price: unitPrice,
        line_total: lineTotal,
        is_available: isAvailable,
        product: {
          id: p.id,
          name: p.name,
          slug: p.slug,
          sku: p.sku,
          price: Number(p.price),
          discount_price: p.discount_price != null ? Number(p.discount_price) : null,
          stock: p.stock,
          is_active: !!p.is_active,
          image_url: p.images?.[0]?.image_url ?? null,
        },
      };
    });
    return { id: 0, items, total_items: totalItems, total_amount: totalAmount };
  }

  async create(user: User, dto: CreateOrderDto, ipAddr = '') {
    const customer = await this.customersService.findOrCreateByUserId(user.id);
    const paymentMethod = await this.paymentsService.findActiveByCode(dto.payment_method);
    if (!paymentMethod) throw new BadRequestException('Phương thức thanh toán không khả dụng');

    const orderId = await this.dataSource.transaction(async (manager) => {
      // Nguồn sản phẩm: báo giá (đơn giá đã chốt) hoặc giỏ hàng (giá bán hiện tại)
      const quote = dto.quote_token
        ? await this.quotesService.getOrderable(dto.quote_token, customer.id, manager)
        : null;
      let cart: Cart | null = null;
      let cartItems: { product_id: number; quantity: number; quotedPrice?: number }[];
      if (quote) {
        cartItems = quote.items.map((i) => ({
          product_id: i.product_id,
          quantity: i.quantity,
          quotedPrice: Number(i.unit_price),
        }));
      } else {
        cart = await manager.getRepository(Cart).findOne({
          where: { customer_id: customer.id, status: 'active' },
          order: { id: 'DESC' },
        });
        cartItems = cart
          ? await manager.getRepository(CartItem).find({ where: { cart_id: cart.id } })
          : [];
        if (!cart || cartItems.length === 0) {
          throw new BadRequestException('Giỏ hàng đang trống');
        }
      }

      // Khoá các dòng sản phẩm để 2 đơn đặt cùng lúc không bán quá tồn kho
      const products = await manager
        .getRepository(Product)
        .createQueryBuilder('p')
        .setLock('pessimistic_write')
        .where('p.id IN (:...ids)', { ids: cartItems.map((i) => i.product_id) })
        .getMany();
      const productMap = new Map(products.map((p) => [p.id, p]));

      const problems: string[] = [];
      const lines = cartItems.map((item) => {
        const product = productMap.get(item.product_id);
        if (!product || !product.is_active) {
          problems.push(`"${product?.name ?? `#${item.product_id}`}" đã ngừng bán`);
        } else if (product.stock < item.quantity) {
          problems.push(
            product.stock <= 0
              ? `"${product.name}" đã hết hàng`
              : `"${product.name}" chỉ còn ${product.stock} sản phẩm`,
          );
        }
        const unitPrice = item.quotedPrice ?? (product ? effectivePrice(product) : 0);
        return { item, unitPrice, subtotal: unitPrice * item.quantity };
      });
      if (problems.length) {
        throw new BadRequestException(
          quote
            ? `Không đặt được theo báo giá: ${problems.join('; ')}. Vui lòng liên hệ cửa hàng.`
            : `Vui lòng cập nhật giỏ hàng: ${problems.join('; ')}`,
        );
      }

      const subtotal = lines.reduce((sum, l) => sum + l.subtotal, 0);
      // Phí ship & điều kiện mã tính trên tạm tính trước giảm giá
      const shippingFee = await this.settingsService.calcShippingFee(subtotal);
      // Báo giá đã là giá ưu đãi riêng → không cộng thêm mã giảm giá
      const applied = dto.coupon_code && !quote
        ? await this.couponsService.apply(dto.coupon_code, subtotal, manager)
        : null;
      const discount = applied?.discount ?? 0;
      const totalAmount = subtotal - discount + shippingFee;

      const shippingAddress: ShippingAddress = {
        full_name: dto.full_name,
        phone: dto.phone,
        address: dto.address,
        ward: dto.ward || undefined,
        district: dto.district || undefined,
        city: dto.city,
      };

      const order = await manager.getRepository(Order).save(
        manager.getRepository(Order).create({
          customer_id: customer.id,
          order_number: generateOrderNumber(),
          status: 'pending',
          subtotal,
          shipping_fee: shippingFee,
          discount_amount: discount,
          tax_amount: 0,
          total_amount: totalAmount,
          shipping_address: JSON.stringify(shippingAddress),
          billing_address: dto.invoice ? JSON.stringify(dto.invoice) : null,
          notes: dto.notes || null,
          coupon_id: applied?.coupon.id ?? null,
        }),
      );

      if (applied) {
        await this.couponsService.redeem(manager, {
          couponId: applied.coupon.id,
          orderId: order.id,
          customerId: customer.id,
          discount,
        });
      }

      await manager.getRepository(OrderDetail).save(
        lines.map((l) =>
          manager.getRepository(OrderDetail).create({
            order_id: order.id,
            product_id: l.item.product_id,
            quantity: l.item.quantity,
            unit_price: l.unitPrice,
            subtotal: l.subtotal,
          }),
        ),
      );

      for (const l of lines) {
        await manager
          .getRepository(Product)
          .decrement({ id: l.item.product_id }, 'stock', l.item.quantity);
      }

      await this.paymentsService.createPendingPayment(manager, {
        orderId: order.id,
        customerId: customer.id,
        paymentMethodId: paymentMethod.id,
        amount: totalAmount,
      });

      if (quote) {
        await this.quotesService.markOrdered(manager, quote.id, order.id, customer.id);
      } else if (cart) {
        // Giỏ đã chuyển thành đơn — lần thêm sản phẩm sau sẽ tạo giỏ mới
        await manager.getRepository(Cart).update(cart.id, { status: 'converted' });
      }

      // Ghi nhớ địa chỉ để lần sau điền sẵn
      await manager.getRepository(Customer).update(customer.id, {
        address: dto.address,
        ward: dto.ward || null,
        district: dto.district || null,
        city: dto.city,
      });
      if (!user.phone) {
        await manager.getRepository(User).update(user.id, { phone: dto.phone });
      }

      return order.id;
    });

    const created = await this.findOneForCustomer(user.id, orderId);
    void this.notifications.orderPlaced(created, { email: user.email, full_name: user.full_name });

    // Thanh toán online: trả link để frontend chuyển khách sang cổng thanh toán
    const payment_url =
      paymentMethod.method_code === 'vnpay'
        ? await this.paymentsService.createVnpayUrl(created, ipAddr)
        : null;
    return { ...created, payment_url };
  }

  /** Thanh toán lại đơn online chưa trả tiền (thanh toán lỗi / khách đóng trang VNPay) */
  async payOnline(userId: number, orderId: number, ipAddr: string) {
    const order = await this.findOneForCustomer(userId, orderId);
    if (!order.can_pay_online) {
      throw new BadRequestException('Đơn hàng không ở trạng thái chờ thanh toán online');
    }
    return { payment_url: await this.paymentsService.createVnpayUrl(order, ipAddr) };
  }

  async findAllForCustomer(userId: number, query: QueryOrdersDto) {
    const customer = await this.customersService.findOrCreateByUserId(userId);
    const qb = this.orderRepository
      .createQueryBuilder('o')
      .where('o.customer_id = :cid', { cid: customer.id });
    if (query.status) qb.andWhere('o.status = :status', { status: query.status });
    return this.paginate(qb, query, false);
  }

  async findOneForCustomer(userId: number, orderId: number) {
    const customer = await this.customersService.findOrCreateByUserId(userId);
    const order = await this.loadFullOrder(orderId);
    if (!order || order.customer_id !== customer.id) {
      throw new NotFoundException(`Đơn hàng #${orderId} không tồn tại`);
    }
    return this.toResponse(order, false);
  }

  async cancelByCustomer(userId: number, orderId: number) {
    const customer = await this.customersService.findOrCreateByUserId(userId);
    const order = await this.orderRepository.findOne({ where: { id: orderId } });
    if (!order || order.customer_id !== customer.id) {
      throw new NotFoundException(`Đơn hàng #${orderId} không tồn tại`);
    }
    if (!CUSTOMER_CANCELLABLE_STATUSES.includes(order.status)) {
      throw new BadRequestException(
        `Không thể huỷ đơn đang ở trạng thái "${ORDER_STATUS_LABELS[order.status]}". Vui lòng liên hệ cửa hàng.`,
      );
    }
    if (order.paid_at) {
      throw new BadRequestException('Đơn hàng đã thanh toán online. Vui lòng liên hệ cửa hàng để huỷ và hoàn tiền.');
    }
    await this.dataSource.transaction((manager) => this.cancelOrder(manager, order));
    return this.findOneForCustomer(userId, orderId);
  }

  /* ─── Admin ─── */

  async adminFindAll(query: QueryOrdersDto) {
    const qb = this.orderRepository
      .createQueryBuilder('o')
      .leftJoin('o.customer', 'c')
      .leftJoin('c.user', 'u');
    if (query.status) qb.andWhere('o.status = :status', { status: query.status });
    if (query.search?.trim()) {
      qb.andWhere(
        '(o.order_number LIKE :s OR o.shipping_address LIKE :s OR u.email LIKE :s OR u.full_name LIKE :s)',
        { s: `%${query.search.trim()}%` },
      );
    }
    return this.paginate(qb, query, true);
  }

  async adminFindOne(orderId: number) {
    const order = await this.loadFullOrder(orderId);
    if (!order) throw new NotFoundException(`Đơn hàng #${orderId} không tồn tại`);
    return this.toResponse(order, true);
  }

  /** Số đơn theo từng trạng thái — cho các tab lọc ở trang admin */
  async adminStats() {
    const rows: { status: OrderStatus; count: string }[] = await this.orderRepository
      .createQueryBuilder('o')
      .select('o.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('o.status')
      .getRawMany();
    const byStatus = Object.fromEntries(ORDER_STATUSES.map((s) => [s, 0])) as Record<OrderStatus, number>;
    for (const r of rows) byStatus[r.status] = Number(r.count);
    return { total: Object.values(byStatus).reduce((a, b) => a + b, 0), by_status: byStatus };
  }

  async adminUpdateStatus(
    orderId: number,
    status: OrderStatus,
    shipping: { providerId?: number; trackingNumber?: string } = {},
  ) {
    const order = await this.orderRepository.findOne({ where: { id: orderId } });
    if (!order) throw new NotFoundException(`Đơn hàng #${orderId} không tồn tại`);

    const allowed = ADMIN_STATUS_TRANSITIONS[order.status];
    if (!allowed.includes(status)) {
      throw new BadRequestException(
        `Không thể chuyển đơn từ "${ORDER_STATUS_LABELS[order.status]}" sang "${ORDER_STATUS_LABELS[status]}"`,
      );
    }

    await this.dataSource.transaction(async (manager) => {
      if (status === 'cancelled') {
        await this.cancelOrder(manager, order);
        return;
      }
      const patch: Partial<Order> = { status };
      if (status === 'shipped') {
        if (!shipping.providerId) throw new BadRequestException('Vui lòng chọn đơn vị vận chuyển');
        const address = parseAddress(order.shipping_address);
        await this.shippingService.createShipment(manager, {
          orderId: order.id,
          orderNumber: order.order_number,
          providerId: shipping.providerId,
          trackingNumber: shipping.trackingNumber,
          recipientAddress: address
            ? [address.full_name, address.phone, address.address, address.ward, address.district, address.city]
                .filter(Boolean)
                .join(', ')
            : order.shipping_address,
          shippingFee: Number(order.shipping_fee),
        });
      }
      if (status === 'delivered') {
        // COD: thu tiền khi giao; đơn online đã có paid_at từ lúc thanh toán thì giữ nguyên
        patch.paid_at = order.paid_at ?? new Date();
        await this.shippingService.markDelivered(manager, order.id);
        await this.warrantyService.activateForOrder(manager, order.id, new Date());
        await this.paymentsService.markPaid(manager, order.id);
        await manager
          .getRepository(Customer)
          .createQueryBuilder()
          .update()
          .set({
            total_orders: () => 'total_orders + 1',
            total_spent: () => `total_spent + ${Number(order.total_amount)}`,
          })
          .where('id = :id', { id: order.customer_id })
          .execute();
      }
      await manager.getRepository(Order).update(order.id, patch);
    });

    const updated = await this.adminFindOne(orderId);
    void this.notifications.statusChanged(updated, updated.customer ?? null);
    return updated;
  }

  /**
   * Xoá hẳn đơn hàng (chỉ admin). Hoàn tác các ảnh hưởng của đơn trước khi xoá:
   * - đơn chưa giao cho vận chuyển (chờ/đã xác nhận/đang xử lý) → trả lại tồn kho
   * - đơn đã giao → trừ lại thống kê mua hàng của khách
   * - nhả mã giảm giá đã dùng
   * Dữ liệu gắn với đơn bị xoá theo: chi tiết, giao dịch, vận chuyển, đổi trả/hoàn tiền, serial bảo hành.
   * Báo giá và đánh giá chỉ bỏ liên kết với đơn (vẫn giữ lại).
   */
  async adminDelete(orderId: number) {
    const order = await this.orderRepository.findOne({ where: { id: orderId } });
    if (!order) throw new NotFoundException(`Đơn hàng #${orderId} không tồn tại`);

    await this.dataSource.transaction(async (manager) => {
      if (['pending', 'confirmed', 'processing'].includes(order.status)) {
        const details = await manager.getRepository(OrderDetail).find({ where: { order_id: order.id } });
        for (const d of details) {
          await manager.getRepository(Product).increment({ id: d.product_id }, 'stock', d.quantity);
        }
      }
      if (order.status === 'delivered') {
        await manager
          .getRepository(Customer)
          .createQueryBuilder()
          .update()
          .set({
            total_orders: () => 'GREATEST(total_orders - 1, 0)',
            total_spent: () => `GREATEST(total_spent - ${Number(order.total_amount)}, 0)`,
          })
          .where('id = :id', { id: order.customer_id })
          .execute();
      }
      await this.couponsService.releaseForOrder(manager, order.id);

      const q = (sql: string) => manager.query(sql, [order.id]);
      await q('UPDATE shop_quotes SET order_id = NULL WHERE order_id = ?');
      await q('UPDATE shop_product_reviews SET order_id = NULL WHERE order_id = ?');
      // Hoàn tiền tham chiếu cả đơn lẫn yêu cầu đổi trả → xoá trước
      await q('DELETE FROM shop_refunds WHERE order_id = ?');
      await q('DELETE FROM shop_return_requests WHERE order_id = ?'); // return_items xoá theo (CASCADE)
      await q(
        'DELETE d FROM shop_transaction_disputes d JOIN shop_transactions t ON t.id = d.transaction_id WHERE t.order_id = ?',
      );
      await q('DELETE FROM shop_transactions WHERE order_id = ?');
      await q('DELETE FROM shop_shipments WHERE order_id = ?'); // tracking xoá theo (CASCADE)
      await q('DELETE FROM shop_warranty_serials WHERE order_id = ?');
      // order_details + analytics xử lý bằng FK (CASCADE / SET NULL)
      await manager.getRepository(Order).delete(order.id);
    });

    return { id: order.id, order_number: order.order_number };
  }

  /* ─── Helpers ─── */

  /** Huỷ đơn: trả lại tồn kho + huỷ giao dịch chờ thanh toán */
  private async cancelOrder(manager: EntityManager, order: Order) {
    const details = await manager.getRepository(OrderDetail).find({ where: { order_id: order.id } });
    for (const d of details) {
      await manager.getRepository(Product).increment({ id: d.product_id }, 'stock', d.quantity);
    }
    await this.paymentsService.cancelPending(manager, order.id);
    await this.couponsService.releaseForOrder(manager, order.id);
    await manager
      .getRepository(Order)
      .update(order.id, { status: 'cancelled', cancelled_at: new Date() });
  }

  private loadFullOrder(orderId: number) {
    return this.fullOrderQuery().where('o.id = :id', { id: orderId }).getOne();
  }

  private fullOrderQuery() {
    return this.orderRepository
      .createQueryBuilder('o')
      .leftJoinAndSelect('o.details', 'd')
      .leftJoinAndSelect('d.product', 'p')
      .leftJoinAndSelect('d.serials', 'ser')
      .leftJoinAndSelect('p.images', 'img')
      .leftJoinAndSelect('o.transactions', 'tx')
      .leftJoinAndSelect('tx.payment_method', 'pm')
      .leftJoinAndSelect('o.coupon', 'cp')
      .leftJoinAndSelect('o.shipments', 'sh')
      .leftJoinAndSelect('sh.provider', 'shp')
      .leftJoinAndSelect('o.customer', 'c')
      .leftJoinAndSelect('c.user', 'u')
      .orderBy('d.id', 'ASC')
      .addOrderBy('img.sort_order', 'ASC');
  }

  /** Phân trang theo id trước rồi mới join chi tiết (join 1-n làm sai skip/take) */
  private async paginate(
    qb: SelectQueryBuilder<Order>,
    query: QueryOrdersDto,
    withCustomer: boolean,
  ) {
    const { page = 1, limit = 10 } = query;
    const total = await qb.getCount();
    const idRows = await qb
      .select('o.id', 'id')
      .orderBy('o.created_at', 'DESC')
      .addOrderBy('o.id', 'DESC')
      .offset((page - 1) * limit)
      .limit(limit)
      .getRawMany<{ id: number }>();
    const ids = idRows.map((r) => r.id);

    let items: ReturnType<OrdersService['toResponse']>[] = [];
    if (ids.length) {
      const orders = await this.fullOrderQuery().where('o.id IN (:...ids)', { ids }).getMany();
      const byId = new Map(orders.map((o) => [o.id, o]));
      items = ids.map((id) => this.toResponse(byId.get(id)!, withCustomer));
    }

    const result: PaginatedResponse<(typeof items)[number]> = {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
    return result;
  }

  private toResponse(order: Order, withCustomer: boolean) {
    const payment = order.transactions?.find((t) => t.transaction_type === 'payment');
    const shipment = [...(order.shipments ?? [])].sort((a, b) => b.id - a.id)[0];
    return {
      id: order.id,
      order_number: order.order_number,
      status: order.status,
      status_label: ORDER_STATUS_LABELS[order.status],
      // Đơn đã thanh toán online phải liên hệ shop để huỷ + hoàn tiền
      can_cancel: CUSTOMER_CANCELLABLE_STATUSES.includes(order.status) && !order.paid_at,
      /** Đơn online chờ xác nhận mà chưa thanh toán xong → cho khách thanh toán lại */
      can_pay_online:
        order.status === 'pending' &&
        payment?.payment_method?.method_code === 'vnpay' &&
        (payment.status === 'pending' || payment.status === 'failed'),
      subtotal: Number(order.subtotal),
      shipping_fee: Number(order.shipping_fee),
      discount_amount: Number(order.discount_amount),
      coupon_code: order.coupon?.coupon_code ?? null,
      shipment: shipment
        ? {
            provider_name: shipment.provider?.provider_name ?? null,
            provider_code: shipment.provider?.provider_code ?? null,
            tracking_number: shipment.tracking_number,
            status: shipment.status,
            shipped_date: shipment.shipped_date,
            actual_delivery_date: shipment.actual_delivery_date,
          }
        : null,
      total_amount: Number(order.total_amount),
      shipping_address: parseAddress(order.shipping_address),
      invoice: parseInvoice(order.billing_address),
      notes: order.notes,
      paid_at: order.paid_at,
      cancelled_at: order.cancelled_at,
      created_at: order.created_at,
      updated_at: order.updated_at,
      payment: payment
        ? {
            method_code: payment.payment_method?.method_code ?? null,
            method_name: payment.payment_method?.method_name ?? null,
            status: payment.status,
          }
        : null,
      items: (order.details ?? []).map((d) => ({
        id: d.id,
        product_id: d.product_id,
        product_name: d.product?.name ?? `Sản phẩm #${d.product_id}`,
        sku: d.product?.sku ?? null,
        image_url: d.product?.images?.[0]?.image_url ?? null,
        quantity: d.quantity,
        unit_price: Number(d.unit_price),
        subtotal: Number(d.subtotal),
        serials: (d.serials ?? [])
          .sort((a, b) => a.id - b.id)
          .map((s) => ({ serial: s.serial, start_date: s.start_date, end_date: s.end_date, warranty_months: s.warranty_months })),
      })),
      ...(withCustomer && {
        customer: order.customer?.user
          ? {
              id: order.customer.id,
              user_id: order.customer.user.id,
              full_name: order.customer.user.full_name,
              email: order.customer.user.email,
              phone: order.customer.user.phone,
            }
          : null,
        allowed_transitions: ADMIN_STATUS_TRANSITIONS[order.status],
      }),
    };
  }
}
