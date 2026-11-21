import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, LessThanOrEqual, Repository } from 'typeorm';
import { User } from '@features/users/entities/user.entity';
import { Product } from '@features/products/entities/product.entity';
import { Order, OrderStatus } from '@features/orders/entities/order.entity';
import { OrderDetail } from '@features/orders/entities/order-detail.entity';
import { SettingsService } from '@features/settings/settings.service';

/** So sánh 30 ngày gần nhất với 30 ngày liền trước */
const PERIOD_DAYS = 30;

export interface StatCard {
  value: number;
  /** % thay đổi so với kỳ trước (làm tròn 1 chữ số), null nếu kỳ trước = 0 */
  change_pct: number | null;
  up: boolean;
}

export interface DashboardStats {
  total_users: number;           // Tổng số người dùng
  user_change_pct: number;       // % thay đổi người dùng mới
  user_change_up: boolean;       // Tăng hay giảm
  total_active_products: number; // Tổng sản phẩm đang bán (active=1)
  product_change_pct: number;    // % thay đổi sản phẩm mới
  product_change_up: boolean;    // Tăng hay giảm
  period_days: number;
  revenue: StatCard;             // Doanh thu đơn đã giao trong kỳ
  new_orders: StatCard;          // Số đơn đặt trong kỳ
  pending_orders: number;        // Đơn chờ xác nhận
  recent_orders: {
    id: number;
    order_number: string;
    customer_name: string;
    first_item: string | null;
    item_count: number;
    total_amount: number;
    status: OrderStatus;
    created_at: Date;
  }[];
  low_stock: { id: number; name: string; sku: string; stock: number }[];
  activity: { type: 'order' | 'user' | 'alert'; text: string; time: Date | null }[];
}

/** % thay đổi thực: (kỳ này − kỳ trước) / kỳ trước */
const calcChange = (current: number, previous: number): StatCard => ({
  value: current,
  change_pct: previous > 0 ? Math.round(((current - previous) / previous) * 1000) / 10 : null,
  up: current >= previous,
});

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(OrderDetail)
    private readonly detailRepo: Repository<OrderDetail>,
    private readonly settingsService: SettingsService,
  ) {}

  async getStats(): Promise<DashboardStats> {
    const now = new Date();
    const periodStart = new Date(now.getTime() - PERIOD_DAYS * 86_400_000);
    const prevStart = new Date(periodStart.getTime() - PERIOD_DAYS * 86_400_000);
    const current = Between(periodStart, now);
    const previous = Between(prevStart, periodStart);

    const [
      total_users,
      total_active_products,
      newUsers,
      prevUsers,
      newProducts,
      prevProducts,
      newOrders,
      prevOrders,
      pending_orders,
      revenue,
      prevRevenue,
    ] = await Promise.all([
      this.userRepo.count(),
      this.productRepo.count({ where: { is_active: 1 } }),
      this.userRepo.count({ where: { created_at: current } }),
      this.userRepo.count({ where: { created_at: previous } }),
      this.productRepo.count({ where: { is_active: 1, created_at: current } }),
      this.productRepo.count({ where: { is_active: 1, created_at: previous } }),
      this.orderRepo.count({ where: { created_at: current } }),
      this.orderRepo.count({ where: { created_at: previous } }),
      this.orderRepo.count({ where: { status: 'pending' } }),
      this.sumRevenue(periodStart, now),
      this.sumRevenue(prevStart, periodStart),
    ]);

    const users = calcChange(newUsers, prevUsers);
    const products = calcChange(newProducts, prevProducts);

    const lowStockThreshold = await this.settingsService.get('low_stock_threshold');
    const [recent_orders, low_stock, recentUsers] = await Promise.all([
      this.recentOrders(),
      this.productRepo.find({
        select: { id: true, name: true, sku: true, stock: true },
        where: { is_active: 1, stock: LessThanOrEqual(lowStockThreshold) },
        order: { stock: 'ASC' },
        take: 5,
      }),
      this.userRepo.find({ order: { created_at: 'DESC' }, take: 5 }),
    ]);

    const activity: DashboardStats['activity'] = [
      ...recent_orders.map((o) => ({
        type: 'order' as const,
        text: `${o.customer_name} đã đặt đơn hàng ${o.order_number}`,
        time: o.created_at,
      })),
      ...recentUsers.map((u) => ({
        type: 'user' as const,
        text: `${u.full_name} đăng ký tài khoản mới`,
        time: u.created_at,
      })),
    ]
      .sort((a, b) => b.time.getTime() - a.time.getTime())
      .slice(0, 6);
    // Cảnh báo tồn kho luôn hiện đầu danh sách
    activity.unshift(
      ...low_stock.slice(0, 2).map((p) => ({
        type: 'alert' as const,
        text: p.stock <= 0 ? `${p.name} đã hết hàng` : `Tồn kho ${p.name} còn ${p.stock} sản phẩm`,
        time: null,
      })),
    );

    return {
      total_users,
      user_change_pct: users.change_pct ?? (newUsers > 0 ? 100 : 0),
      user_change_up: users.up,
      total_active_products,
      product_change_pct: products.change_pct ?? (newProducts > 0 ? 100 : 0),
      product_change_up: products.up,
      period_days: PERIOD_DAYS,
      revenue: calcChange(revenue, prevRevenue),
      new_orders: calcChange(newOrders, prevOrders),
      pending_orders,
      recent_orders,
      low_stock,
      activity,
    };
  }

  /** Doanh thu = tổng tiền các đơn đã giao (COD: giao thành công mới thu tiền), theo ngày thanh toán */
  private async sumRevenue(from: Date, to: Date): Promise<number> {
    const row = await this.orderRepo
      .createQueryBuilder('o')
      .select('COALESCE(SUM(o.total_amount), 0)', 'sum')
      .where('o.status = :status', { status: 'delivered' })
      .andWhere('o.paid_at BETWEEN :from AND :to', { from, to })
      .getRawOne<{ sum: string }>();
    return Number(row?.sum ?? 0);
  }

  private async recentOrders(): Promise<DashboardStats['recent_orders']> {
    const orders = await this.orderRepo.find({
      relations: { customer: { user: true } },
      order: { created_at: 'DESC' },
      take: 5,
    });
    if (orders.length === 0) return [];

    const details = await this.detailRepo.find({
      where: { order_id: In(orders.map((o) => o.id)) },
      relations: { product: true },
      order: { id: 'ASC' },
    });

    return orders.map((o) => {
      const items = details.filter((d) => d.order_id === o.id);
      return {
        id: o.id,
        order_number: o.order_number,
        customer_name: o.customer?.user?.full_name ?? 'Khách hàng',
        first_item: items[0]?.product?.name ?? null,
        item_count: items.length,
        total_amount: Number(o.total_amount),
        status: o.status,
        created_at: o.created_at,
      };
    });
  }
}
