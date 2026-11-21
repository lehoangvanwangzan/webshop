import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { settingsApi } from '../api/settings.api';
import type { Settings } from '../types/settings.types';

/** Thông tin cửa hàng & phí ship — dùng ở footer, trang sản phẩm (không cần đăng nhập) */
export function usePublicSettings() {
  return useQuery({
    queryKey: ['settings-public'],
    queryFn: settingsApi.getPublic,
    staleTime: 10 * 60 * 1000,
  });
}

export function useSettings() {
  return useQuery({ queryKey: ['settings'], queryFn: settingsApi.getAll });
}

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (changes: Partial<Settings>) => settingsApi.update(changes),
    onSuccess: (settings) => {
      qc.setQueryData(['settings'], settings);
      qc.invalidateQueries({ queryKey: ['settings-public'] });
    },
  });
}

export function usePaymentMethods() {
  return useQuery({ queryKey: ['payment-methods'], queryFn: settingsApi.getPaymentMethods });
}

export function useTogglePaymentMethod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, is_active }: { id: number; is_active: boolean }) =>
      settingsApi.togglePaymentMethod(id, is_active),
    onSuccess: (methods) => qc.setQueryData(['payment-methods'], methods),
  });
}
