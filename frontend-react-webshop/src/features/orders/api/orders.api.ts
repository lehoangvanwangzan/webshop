import apiClient from '@shared/lib/axios';
import type { ApiResponse, PaginatedResponse } from '@shared/types/api.types';
import type {
  AdminOrder,
  CheckoutPreview,
  CreateOrderPayload,
  Order,
  OrderQueryParams,
  OrderStats,
  OrderStatus,
  ShippingProvider,
} from '../types/orders.types';

export interface PaymentResult {
  status: 'success' | 'failed' | 'invalid';
  message: string;
  order_id: number | null;
  order_number: string | null;
}

export const ordersApi = {
  checkoutPreview: async (coupon?: string, quote?: string) => {
    const { data } = await apiClient.get<ApiResponse<CheckoutPreview>>('/orders/checkout-preview', {
      params: { coupon: coupon || undefined, quote: quote || undefined },
    });
    return data.data;
  },
  /** payment_url có giá trị khi chọn thanh toán online — chuyển khách sang cổng thanh toán */
  create: async (payload: CreateOrderPayload) => {
    const { data } = await apiClient.post<ApiResponse<Order & { payment_url: string | null }>>('/orders', payload);
    return data.data;
  },
  payOnline: async (orderId: number) => {
    const { data } = await apiClient.post<ApiResponse<{ payment_url: string }>>(`/orders/${orderId}/pay`);
    return data.data;
  },
  /** search: nguyên query string VNPay gắn vào return URL */
  verifyVnpayReturn: async (search: string) => {
    const { data } = await apiClient.get<ApiResponse<PaymentResult>>(`/payments/vnpay/return${search}`);
    return data.data;
  },
  findMine: async (params?: OrderQueryParams) => {
    const { data } = await apiClient.get<ApiResponse<PaginatedResponse<Order>>>('/orders', { params });
    return data.data;
  },
  findMineOne: async (id: number) => {
    const { data } = await apiClient.get<ApiResponse<Order>>(`/orders/${id}`);
    return data.data;
  },
  cancelMine: async (id: number) => {
    const { data } = await apiClient.patch<ApiResponse<Order>>(`/orders/${id}/cancel`);
    return data.data;
  },
};

export const adminOrdersApi = {
  findAll: async (params?: OrderQueryParams) => {
    const { data } = await apiClient.get<ApiResponse<PaginatedResponse<AdminOrder>>>('/admin/orders', { params });
    return data.data;
  },
  stats: async () => {
    const { data } = await apiClient.get<ApiResponse<OrderStats>>('/admin/orders/stats');
    return data.data;
  },
  findOne: async (id: number) => {
    const { data } = await apiClient.get<ApiResponse<AdminOrder>>(`/admin/orders/${id}`);
    return data.data;
  },
  updateStatus: async (
    id: number,
    status: OrderStatus,
    shipping?: { shipping_provider_id: number; tracking_number?: string },
  ) => {
    const { data } = await apiClient.patch<ApiResponse<AdminOrder>>(`/admin/orders/${id}/status`, { status, ...shipping });
    return data.data;
  },
  /** Xoá hẳn đơn hàng (chỉ admin) */
  remove: async (id: number) => {
    const { data } = await apiClient.delete<ApiResponse<{ id: number; order_number: string }>>(`/admin/orders/${id}`);
    return data.data;
  },
  shippingProviders: async () => {
    const { data } = await apiClient.get<ApiResponse<ShippingProvider[]>>('/admin/shipping-providers');
    return data.data;
  },
};
