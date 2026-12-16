import apiClient from '@shared/lib/axios';
import type { ApiResponse } from '@shared/types/api.types';

export interface CrawlerSource {
  code: string;
  name: string;
  home_url: string;
  brand_name: string;
  suggested_brand_id: number | null;
}

export interface ExistingProductRef {
  id: number;
  sku: string;
  name: string;
}

export interface CrawlListRow {
  url: string;
  group: string;
  group_label: string;
  model_hint: string;
  existing_product: ExistingProductRef | null;
  /** Ảnh đại diện đã có trong bộ nhớ đệm server (null = không có ảnh; thiếu = chưa lấy) */
  thumbnail?: string | null;
}

export interface CrawledProduct {
  source_url: string;
  model: string;
  name: string;
  short_description: string;
  description: string;
  specs: { name: string; value: string }[];
  image_urls: string[];
  group: string;
  existing_product: ExistingProductRef | null;
}

export interface CrawlImportPayload {
  source: string;
  url: string;
  category_id: number;
  child_category_id?: number | null;
  brand_id?: number | null;
  price?: number;
  stock?: number;
  is_active?: number;
  warranty_months?: number;
  update_existing?: boolean;
  download_images?: boolean;
}

export interface CrawlImportResult {
  status: 'created' | 'updated' | 'skipped';
  product_id: number;
  sku: string;
  name: string;
  images_saved: number;
  warnings: string[];
}

/** Cào/nhập sản phẩm có thể chậm (tải trang + ảnh) */
const SLOW = { timeout: 120_000 };

export const productCrawlerApi = {
  sources: async () => {
    const { data } = await apiClient.get<ApiResponse<CrawlerSource[]>>('/admin/product-crawler/sources');
    return data.data;
  },

  list: async (source: string, refresh = false) => {
    const { data } = await apiClient.get<ApiResponse<CrawlListRow[]>>('/admin/product-crawler/products', {
      params: { source, ...(refresh ? { refresh: '1' } : {}) },
      ...SLOW,
    });
    return data.data;
  },

  /** Ảnh đại diện cho tối đa 30 model (server đọc trang sản phẩm, có bộ nhớ đệm) */
  thumbnails: async (source: string, urls: string[]) => {
    const { data } = await apiClient.post<ApiResponse<Record<string, string | null>>>(
      '/admin/product-crawler/thumbnails',
      { source, urls },
      SLOW,
    );
    return data.data;
  },

  preview: async (source: string, url: string) => {
    const { data } = await apiClient.post<ApiResponse<CrawledProduct>>(
      '/admin/product-crawler/preview',
      { source, url },
      SLOW,
    );
    return data.data;
  },

  importOne: async (payload: CrawlImportPayload) => {
    const { data } = await apiClient.post<ApiResponse<CrawlImportResult>>(
      '/admin/product-crawler/import',
      payload,
      SLOW,
    );
    return data.data;
  },
};

export const apiErrorMessage = (e: unknown, fallback = 'Có lỗi xảy ra'): string => {
  const msg = (e as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  if (Array.isArray(msg)) return msg.join(', ');
  return msg || (e as Error)?.message || fallback;
};
