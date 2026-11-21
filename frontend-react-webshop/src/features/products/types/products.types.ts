export interface ProductSpec {
  name: string;
  value: string;
}

export interface ProductImage {
  id: number;
  product_id: number;
  image_url: string;
  sort_order: number;
  created_at: string;
}

export interface Product {
  id: number;
  name: string;
  slug: string;
  sku: string;
  short_description?: string;
  description?: string;
  price: number;
  discount_price?: number;
  stock: number;
  is_active: number;
  is_featured: boolean;
  category_id: number;
  child_category_id?: number | null;
  brand_id?: number;
  /** Thông số kỹ thuật [{ name, value }] */
  specs?: ProductSpec[] | null;
  /** Thời hạn bảo hành (tháng) */
  warranty_months?: number;
  created_at: string;
  updated_at: string;
  category?: { id: number; name: string; slug: string };
  child_category?: { id: number; name: string; slug: string } | null;
  brand?: { id: number; name: string; slug: string };
  images?: ProductImage[];
  /** Điểm đánh giá tổng hợp (null nếu chưa có đánh giá) */
  rating_summary?: { average_rating: number; total_reviews: number } | null;
  /** Chỉ có ở API chi tiết: số lượng đã bán (đơn chưa huỷ) */
  sold_count?: number;
}

export interface CreateProductPayload {
  name: string;
  slug: string;
  sku: string;
  price: number;
  stock: number;
  category_id: number;
  child_category_id?: number | null;
  discount_price?: number;
  brand_id?: number;
  short_description?: string;
  description?: string;
  is_active?: number;
  is_featured?: boolean;
  specs?: ProductSpec[] | null;
  warranty_months?: number;
}

export type UpdateProductPayload = Partial<CreateProductPayload>;

export interface ProductQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  is_active?: number;
  is_featured?: number;
  category_id?: number;
  child_category_id?: number;
  /** slug danh mục cha hoặc con */
  category?: string;
  brand_id?: number;
  /** slug thương hiệu */
  brand?: string;
  min_price?: number;
  max_price?: number;
  in_stock?: number;
  sort?: ProductSort;
}

export type ProductSort = 'newest' | 'price_asc' | 'price_desc' | 'name_asc' | 'featured';
