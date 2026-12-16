import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { ordersApi, adminOrdersApi } from '../api/orders.api';
import type { CreateOrderPayload, OrderQueryParams, OrderStatus } from '../types/orders.types';
import { useAuthStore } from '@features/auth/stores/auth.store';

/* ─── Khách hàng ─── */

export function useCheckoutPreview(coupon?: string, quote?: string) {
  return useQuery({
    queryKey: ['checkout-preview', coupon ?? null, quote ?? null],
    queryFn: () => ordersApi.checkoutPreview(coupon, quote),
    retry: quote ? false : undefined,
    // Áp / bỏ mã giảm giá không làm trang nháy về trạng thái loading
    placeholderData: keepPreviousData,
    // Luôn lấy giá / tồn kho mới nhất khi vào trang checkout
    staleTime: 0,
    gcTime: 0,
  });
}

export function useCreateOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateOrderPayload) => ordersApi.create(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cart'] }); // giỏ đã chuyển thành đơn
      qc.invalidateQueries({ queryKey: ['my-orders'] });
      qc.invalidateQueries({ queryKey: ['my-quotes'] });
      qc.invalidateQueries({ queryKey: ['quote-view'] });
    },
  });
}

export function useMyOrders(params: OrderQueryParams) {
  const userId = useAuthStore((s) => s.user?.id);
  return useQuery({
    queryKey: ['my-orders', userId, params],
    queryFn: () => ordersApi.findMine(params),
    placeholderData: keepPreviousData,
  });
}

export function useMyOrder(id: number) {
  return useQuery({
    queryKey: ['my-order', id],
    queryFn: () => ordersApi.findMineOne(id),
    enabled: !!id,
  });
}

export function useCancelMyOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => ordersApi.cancelMine(id),
    onSuccess: (order) => {
      qc.setQueryData(['my-order', order.id], order);
      qc.invalidateQueries({ queryKey: ['my-orders'] });
    },
  });
}

/* ─── Admin ─── */

export function useAdminOrders(params: OrderQueryParams) {
  return useQuery({
    queryKey: ['admin-orders', params],
    queryFn: () => adminOrdersApi.findAll(params),
    placeholderData: keepPreviousData,
  });
}

export function useAdminOrderStats() {
  return useQuery({
    queryKey: ['admin-orders', 'stats'],
    queryFn: () => adminOrdersApi.stats(),
  });
}

export function useAdminOrder(id: number | null) {
  return useQuery({
    queryKey: ['admin-order', id],
    queryFn: () => adminOrdersApi.findOne(id!),
    enabled: !!id,
  });
}

export function useUpdateOrderStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      status,
      shipping,
    }: {
      id: number;
      status: OrderStatus;
      shipping?: { shipping_provider_id: number; tracking_number?: string };
    }) => adminOrdersApi.updateStatus(id, status, shipping),
    onSuccess: (order) => {
      qc.setQueryData(['admin-order', order.id], order);
      qc.invalidateQueries({ queryKey: ['admin-orders'] });
    },
  });
}

export function useDeleteOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => adminOrdersApi.remove(id),
    onSuccess: (_res, id) => {
      qc.removeQueries({ queryKey: ['admin-order', id] });
      qc.invalidateQueries({ queryKey: ['admin-orders'] });
    },
  });
}
