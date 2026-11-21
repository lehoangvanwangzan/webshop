import apiClient from '@shared/lib/axios';
import type { ApiResponse, PaginatedResponse } from '@shared/types/api.types';
import type {
  ProductReviewsResponse,
  MyReviewStatus,
  Review,
  ReviewPayload,
  AdminReview,
  AdminReviewQueryParams,
} from '../types/reviews.types';

export const reviewsApi = {
  findForProduct: async (productId: number, params?: { page?: number; limit?: number; rating?: number }) => {
    const { data } = await apiClient.get<ApiResponse<ProductReviewsResponse>>(`/products/${productId}/reviews`, { params });
    return data.data;
  },
  myStatus: async (productId: number) => {
    const { data } = await apiClient.get<ApiResponse<MyReviewStatus>>(`/products/${productId}/reviews/me`);
    return data.data;
  },
  upsert: async (productId: number, payload: ReviewPayload) => {
    const { data } = await apiClient.put<ApiResponse<Review>>(`/products/${productId}/reviews/me`, payload);
    return data.data;
  },
  removeOwn: async (productId: number) => {
    const { data } = await apiClient.delete<ApiResponse<{ deleted: boolean }>>(`/products/${productId}/reviews/me`);
    return data.data;
  },

  // Admin
  adminFindAll: async (params?: AdminReviewQueryParams) => {
    const { data } = await apiClient.get<ApiResponse<PaginatedResponse<AdminReview>>>('/admin/reviews', { params });
    return data.data;
  },
  setVisibility: async (id: number, is_approved: boolean) => {
    const { data } = await apiClient.patch<ApiResponse<{ id: number; is_approved: boolean }>>(
      `/admin/reviews/${id}/visibility`,
      { is_approved },
    );
    return data.data;
  },
  reply: async (id: number, response_text: string) => {
    const { data } = await apiClient.put<ApiResponse<Review>>(`/admin/reviews/${id}/response`, { response_text });
    return data.data;
  },
  removeReply: async (id: number) => {
    const { data } = await apiClient.delete<ApiResponse<{ deleted: boolean }>>(`/admin/reviews/${id}/response`);
    return data.data;
  },
  remove: async (id: number) => {
    const { data } = await apiClient.delete<ApiResponse<{ deleted: boolean }>>(`/admin/reviews/${id}`);
    return data.data;
  },
};
