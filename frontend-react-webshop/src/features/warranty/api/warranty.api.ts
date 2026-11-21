import apiClient from '@shared/lib/axios';
import type { ApiResponse } from '@shared/types/api.types';

export interface WarrantyLookup {
  serial: string;
  /** pending = đơn chưa giao (chưa bắt đầu tính bảo hành) */
  status: 'active' | 'expired' | 'pending';
  warranty_months: number;
  start_date: string | null;
  end_date: string | null;
  days_left: number;
  product: { id: number; name: string; slug: string; sku: string; image_url: string | null } | null;
}

export interface OrderSerial {
  id: number;
  serial: string;
  order_detail_id: number;
  start_date: string | null;
  end_date: string | null;
}

export const warrantyApi = {
  lookup: async (serial: string) => {
    const { data } = await apiClient.get<ApiResponse<WarrantyLookup>>('/warranty/lookup', { params: { serial } });
    return data.data;
  },
  setSerials: async (orderId: number, items: { order_detail_id: number; serials: string[] }[]) => {
    const { data } = await apiClient.put<ApiResponse<OrderSerial[]>>(`/admin/orders/${orderId}/serials`, { items });
    return data.data;
  },
};
