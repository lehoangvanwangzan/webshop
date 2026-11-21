import type { PaginatedResponse } from '@shared/types/api.types';

export interface RatingSummary {
  average_rating: number;
  total_reviews: number;
  rating_5_count: number;
  rating_4_count: number;
  rating_3_count: number;
  rating_2_count: number;
  rating_1_count: number;
}

export interface Review {
  id: number;
  product_id: number;
  rating: number;
  title: string | null;
  content: string | null;
  verified_purchase: boolean;
  created_at: string;
  updated_at: string;
  author: { name: string; avatar_url: string | null };
  response: { text: string; date: string; responder: string } | null;
}

export interface ProductReviewsResponse extends PaginatedResponse<Review> {
  summary: RatingSummary;
}

export interface MyReviewStatus {
  can_review: boolean;
  reason: string | null;
  review: Review | null;
}

export interface ReviewPayload {
  rating: number;
  title?: string;
  content: string;
}

export interface AdminReview extends Review {
  is_approved: boolean;
  product: { id: number; name: string } | null;
  customer_email: string | null;
}

export interface AdminReviewQueryParams {
  page?: number;
  limit?: number;
  rating?: number;
  status?: 'visible' | 'hidden';
  search?: string;
}
