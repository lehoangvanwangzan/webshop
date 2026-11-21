import apiClient from '@shared/lib/axios';
import type { ApiResponse } from '@shared/types/api.types';
import type { Settings, PublicSettings, PaymentMethod } from '../types/settings.types';

export const settingsApi = {
  getPublic: async () => {
    const { data } = await apiClient.get<ApiResponse<PublicSettings>>('/settings/public');
    return data.data;
  },
  getAll: async () => {
    const { data } = await apiClient.get<ApiResponse<Settings>>('/settings');
    return data.data;
  },
  update: async (changes: Partial<Settings>) => {
    const { data } = await apiClient.patch<ApiResponse<Settings>>('/settings', changes);
    return data.data;
  },
  getPaymentMethods: async () => {
    const { data } = await apiClient.get<ApiResponse<PaymentMethod[]>>('/admin/payment-methods');
    return data.data;
  },
  togglePaymentMethod: async (id: number, is_active: boolean) => {
    const { data } = await apiClient.patch<ApiResponse<PaymentMethod[]>>(`/admin/payment-methods/${id}`, { is_active });
    return data.data;
  },
};
