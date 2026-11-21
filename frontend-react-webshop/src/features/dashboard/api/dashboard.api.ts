import apiClient from '@shared/lib/axios';
import type { ApiResponse } from '@shared/types/api.types';
import type { OrderStatus } from '@features/orders/types/orders.types';

export interface StatCard {
  value: number;
  /** % thay đổi so với kỳ trước, null nếu kỳ trước không có dữ liệu */
  change_pct: number | null;
  up: boolean;
}

export interface DashboardStats {
  total_users: number;           // Tổng số người dùng
  user_change_pct: number;       // % thay đổi người dùng
  user_change_up: boolean;       // Tăng hay giảm
  total_active_products: number; // Tổng sản phẩm đang bán
  product_change_pct: number;    // % thay đổi sản phẩm đang bán
  product_change_up: boolean;    // Tăng hay giảm
  period_days: number;
  revenue: StatCard;             // Doanh thu đơn đã giao trong kỳ
  new_orders: StatCard;          // Số đơn đặt trong kỳ
  pending_orders: number;
  recent_orders: {
    id: number;
    order_number: string;
    customer_name: string;
    first_item: string | null;
    item_count: number;
    total_amount: number;
    status: OrderStatus;
    created_at: string;
  }[];
  low_stock: { id: number; name: string; sku: string; stock: number }[];
  activity: { type: 'order' | 'user' | 'alert'; text: string; time: string | null }[];
}

export const dashboardApi = {
  getStats: async (): Promise<DashboardStats> => {
    const { data } = await apiClient.get<ApiResponse<DashboardStats>>('/dashboard/stats');
    return data.data;
  },
};
