import apiClient from '@shared/lib/axios';
import type { ApiResponse, PaginatedResponse } from '@shared/types/api.types';
import type {
  ReturnReason,
  ReturnRequest,
  MyReturnsResponse,
  CreateReturnPayload,
  RefundPayload,
  ReturnStatus,
} from '../types/returns.types';

export const returnsApi = {
  reasons: async () => {
    const { data } = await apiClient.get<ApiResponse<ReturnReason[]>>('/returns/reasons');
    return data.data;
  },
  findForOrder: async (orderId: number) => {
    const { data } = await apiClient.get<ApiResponse<MyReturnsResponse>>('/returns', { params: { order_id: orderId } });
    return data.data;
  },
  create: async (payload: CreateReturnPayload) => {
    const { data } = await apiClient.post<ApiResponse<ReturnRequest>>('/returns', payload);
    return data.data;
  },

  // Admin
  adminFindAll: async (params: { page?: number; limit?: number; status?: ReturnStatus }) => {
    const { data } = await apiClient.get<ApiResponse<PaginatedResponse<ReturnRequest>>>('/admin/returns', { params });
    return data.data;
  },
  approve: async (id: number) => {
    const { data } = await apiClient.patch<ApiResponse<ReturnRequest>>(`/admin/returns/${id}/approve`);
    return data.data;
  },
  reject: async (id: number, reason: string) => {
    const { data } = await apiClient.patch<ApiResponse<ReturnRequest>>(`/admin/returns/${id}/reject`, { reason });
    return data.data;
  },
  receive: async (id: number) => {
    const { data } = await apiClient.patch<ApiResponse<ReturnRequest>>(`/admin/returns/${id}/receive`);
    return data.data;
  },
  refund: async (id: number, payload: RefundPayload) => {
    const { data } = await apiClient.patch<ApiResponse<ReturnRequest>>(`/admin/returns/${id}/refund`, payload);
    return data.data;
  },
};
