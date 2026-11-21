import apiClient from '@shared/lib/axios';
import type { ApiResponse, PaginatedResponse } from '@shared/types/api.types';
import type { Coupon, CouponPayload, CouponQueryParams } from '../types/coupons.types';

export const couponsApi = {
  findAll: async (params?: CouponQueryParams) => {
    const { data } = await apiClient.get<ApiResponse<PaginatedResponse<Coupon>>>('/admin/coupons', { params });
    return data.data;
  },
  create: async (payload: CouponPayload) => {
    const { data } = await apiClient.post<ApiResponse<Coupon>>('/admin/coupons', payload);
    return data.data;
  },
  update: async (id: number, payload: Partial<CouponPayload>) => {
    const { data } = await apiClient.patch<ApiResponse<Coupon>>(`/admin/coupons/${id}`, payload);
    return data.data;
  },
  remove: async (id: number) => {
    const { data } = await apiClient.delete<ApiResponse<{ deleted: boolean }>>(`/admin/coupons/${id}`);
    return data.data;
  },
};
