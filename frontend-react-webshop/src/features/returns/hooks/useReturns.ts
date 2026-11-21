import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { returnsApi } from '../api/returns.api';
import type { CreateReturnPayload, RefundPayload, ReturnStatus } from '../types/returns.types';

export function useReturnReasons(enabled = true) {
  return useQuery({ queryKey: ['return-reasons'], queryFn: returnsApi.reasons, enabled, staleTime: 30 * 60 * 1000 });
}

export function useOrderReturns(orderId: number, enabled = true) {
  return useQuery({
    queryKey: ['order-returns', orderId],
    queryFn: () => returnsApi.findForOrder(orderId),
    enabled: !!orderId && enabled,
  });
}

export function useCreateReturn(orderId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateReturnPayload) => returnsApi.create(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['order-returns', orderId] }),
  });
}

/* ─── Admin ─── */

export function useAdminReturns(params: { page: number; status?: ReturnStatus }) {
  return useQuery({
    queryKey: ['admin-returns', params],
    queryFn: () => returnsApi.adminFindAll({ ...params, limit: 20 }),
    placeholderData: keepPreviousData,
  });
}

export function useReturnAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (
      action:
        | { type: 'approve' | 'receive'; id: number }
        | { type: 'reject'; id: number; reason: string }
        | { type: 'refund'; id: number; payload: RefundPayload },
    ) => {
      switch (action.type) {
        case 'approve':
          return returnsApi.approve(action.id);
        case 'receive':
          return returnsApi.receive(action.id);
        case 'reject':
          return returnsApi.reject(action.id, action.reason);
        case 'refund':
          return returnsApi.refund(action.id, action.payload);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-returns'] });
      qc.invalidateQueries({ queryKey: ['admin-orders'] });
      qc.invalidateQueries({ queryKey: ['products'] });
    },
  });
}
