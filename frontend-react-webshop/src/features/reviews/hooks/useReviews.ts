import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { useAuthStore } from '@features/auth/stores/auth.store';
import { reviewsApi } from '../api/reviews.api';
import type { ReviewPayload, AdminReviewQueryParams } from '../types/reviews.types';

export function useProductReviews(productId: number, params: { page: number; rating?: number }) {
  return useQuery({
    queryKey: ['reviews', productId, params],
    queryFn: () => reviewsApi.findForProduct(productId, { ...params, limit: 5 }),
    enabled: !!productId,
    placeholderData: keepPreviousData,
  });
}

export function useMyReviewStatus(productId: number) {
  const userId = useAuthStore((s) => s.user?.id);
  return useQuery({
    queryKey: ['my-review', productId, userId],
    queryFn: () => reviewsApi.myStatus(productId),
    enabled: !!productId && !!userId,
  });
}

/** Sau khi viết / sửa / xoá đánh giá: tải lại danh sách, trạng thái của tôi và điểm trên sản phẩm */
function useInvalidateReviews(productId: number) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['reviews', productId] });
    qc.invalidateQueries({ queryKey: ['my-review', productId] });
    qc.invalidateQueries({ queryKey: ['product', productId] });
    qc.invalidateQueries({ queryKey: ['products'] });
  };
}

export function useUpsertReview(productId: number) {
  const invalidate = useInvalidateReviews(productId);
  return useMutation({
    mutationFn: (payload: ReviewPayload) => reviewsApi.upsert(productId, payload),
    onSuccess: invalidate,
  });
}

export function useDeleteMyReview(productId: number) {
  const invalidate = useInvalidateReviews(productId);
  return useMutation({
    mutationFn: () => reviewsApi.removeOwn(productId),
    onSuccess: invalidate,
  });
}

/* ─── Admin ─── */

export function useAdminReviews(params: AdminReviewQueryParams) {
  return useQuery({
    queryKey: ['admin-reviews', params],
    queryFn: () => reviewsApi.adminFindAll(params),
    placeholderData: keepPreviousData,
  });
}

function useAdminReviewMutation<TVars>(fn: (vars: TVars) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-reviews'] });
      qc.invalidateQueries({ queryKey: ['reviews'] });
    },
  });
}

export const useSetReviewVisibility = () =>
  useAdminReviewMutation(({ id, is_approved }: { id: number; is_approved: boolean }) =>
    reviewsApi.setVisibility(id, is_approved),
  );

export const useReplyReview = () =>
  useAdminReviewMutation(({ id, text }: { id: number; text: string }) => reviewsApi.reply(id, text));

export const useRemoveReviewReply = () => useAdminReviewMutation((id: number) => reviewsApi.removeReply(id));

export const useDeleteReview = () => useAdminReviewMutation((id: number) => reviewsApi.remove(id));
