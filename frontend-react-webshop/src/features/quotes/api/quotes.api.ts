import apiClient from '@shared/lib/axios';
import type { ApiResponse, PaginatedResponse } from '@shared/types/api.types';
import type { AdminQuoteRow, CreateQuotePayload, MyQuote, Quote, SendQuotePayload } from '../types/quotes.types';

export const quotesApi = {
  create: async (payload: CreateQuotePayload) => {
    const { data } = await apiClient.post<ApiResponse<Quote>>('/quotes', payload);
    return data.data;
  },
  findMine: async () => {
    const { data } = await apiClient.get<ApiResponse<MyQuote[]>>('/quotes');
    return data.data;
  },
  findByToken: async (token: string) => {
    const { data } = await apiClient.get<ApiResponse<Quote>>(`/quotes/view/${token}`);
    return data.data;
  },
  adminList: async (params: { page?: number; status?: string; search?: string }) => {
    const { data } = await apiClient.get<ApiResponse<PaginatedResponse<AdminQuoteRow>>>('/admin/quotes', { params });
    return data.data;
  },
  adminFindOne: async (id: number) => {
    const { data } = await apiClient.get<ApiResponse<Quote>>(`/admin/quotes/${id}`);
    return data.data;
  },
  send: async (id: number, payload: SendQuotePayload) => {
    const { data } = await apiClient.patch<ApiResponse<Quote>>(`/admin/quotes/${id}/send`, payload);
    return data.data;
  },
  reject: async (id: number, reason?: string) => {
    const { data } = await apiClient.patch<ApiResponse<Quote>>(`/admin/quotes/${id}/reject`, { reason });
    return data.data;
  },
};
