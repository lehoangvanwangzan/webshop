export type DiscountType = 'percentage' | 'fixed_amount';

export interface Coupon {
  id: number;
  coupon_code: string;
  discount_type: DiscountType;
  discount_value: number;
  max_discount_amount: number | null;
  min_purchase_amount: number | null;
  max_usage_count: number | null;
  current_usage_count: number;
  validity_start: string | null;
  validity_end: string | null;
  is_active: boolean;
  created_at: string;
  /** Mô tả sinh từ backend, VD: "Giảm 10% (tối đa 200.000đ) cho đơn từ 1.000.000đ" */
  description: string;
}

export interface CouponPayload {
  coupon_code: string;
  discount_type: DiscountType;
  discount_value: number;
  max_discount_amount?: number | null;
  min_purchase_amount?: number | null;
  max_usage_count?: number | null;
  validity_start?: string | null;
  validity_end?: string | null;
  is_active?: boolean;
}

export type CouponStatusFilter = 'active' | 'inactive' | 'expired';

export interface CouponQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: CouponStatusFilter;
}
