import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { couponsApi } from '../api/coupons.api';
import type { CouponPayload, CouponQueryParams } from '../types/coupons.types';

export function useCoupons(params?: CouponQueryParams) {
  return useQuery({
    queryKey: ['coupons', params],
    queryFn: () => couponsApi.findAll(params),
    placeholderData: keepPreviousData,
  });
}

export function useCreateCoupon() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CouponPayload) => couponsApi.create(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['coupons'] }),
  });
}

export function useUpdateCoupon() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Partial<CouponPayload> }) => couponsApi.update(id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['coupons'] }),
  });
}

export function useDeleteCoupon() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => couponsApi.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['coupons'] }),
  });
}
