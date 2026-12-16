import apiClient from '@shared/lib/axios';
import type { ApiResponse } from '@shared/types/api.types';

export interface ShopeeStatus {
  configured: boolean;
  env: 'test' | 'live';
  redirect_url: string;
  shop: {
    shop_id: string;
    shop_name: string | null;
    refresh_expires_at: string;
    connected_at: string;
  } | null;
}

export interface ShopeeCategory {
  category_id: number;
  name: string;
  path: string;
}

export interface ShopeeAttribute {
  attribute_id: number;
  name: string;
  mandatory: boolean;
  input: 'select' | 'multi_select' | 'combo' | 'multi_combo' | 'text';
  values: { value_id: number; name: string; unit?: string }[];
  units: string[];
}

export interface ShopeeAttributeChoice {
  attribute_id: number;
  value_ids?: number[];
  text?: string;
  unit?: string;
}

export interface ShopeePublishPayload {
  category_id: number;
  item_name: string;
  description: string;
  price: number;
  stock: number;
  weight: number;
  length: number;
  width: number;
  height: number;
  logistic_ids: number[];
  brand: { brand_id: number; original_brand_name: string };
  attributes: ShopeeAttributeChoice[];
  item_status: 'NORMAL' | 'UNLIST';
}

export interface ShopeeDraft {
  product: {
    id: number;
    name: string;
    sku: string;
    price: number;
    stock: number;
    brand_name: string | null;
    images: string[];
    specs: { name: string; value: string }[];
    warranty_months: number | null;
  };
  defaults: { item_name: string; description: string; price: number; stock: number };
  linked: {
    item_id: string;
    category_id: number;
    url: string;
    last_payload: Partial<ShopeePublishPayload> | null;
    updated_at: string;
  } | null;
  warnings: string[];
}

export interface ShopeePublishResult {
  action: 'created' | 'updated';
  item_id: string;
  images: number;
  url: string;
}

const BASE = '/admin/shopee';
/** Upload ảnh + gọi Shopee có thể lâu */
const SLOW = { timeout: 120_000 };

const unwrap = <T,>(p: Promise<{ data: ApiResponse<T> }>) => p.then((r) => r.data.data);

export const shopeeApi = {
  status: () => unwrap<ShopeeStatus>(apiClient.get(`${BASE}/status`)),
  authUrl: () => unwrap<{ url: string }>(apiClient.get(`${BASE}/auth-url`)),
  disconnect: () => unwrap<{ disconnected: boolean }>(apiClient.delete(`${BASE}/connection`)),
  categories: (refresh = false) =>
    unwrap<ShopeeCategory[]>(apiClient.get(`${BASE}/categories`, { params: refresh ? { refresh: 1 } : {}, ...SLOW })),
  attributes: (categoryId: number) =>
    unwrap<ShopeeAttribute[]>(apiClient.get(`${BASE}/categories/${categoryId}/attributes`, SLOW)),
  brands: (categoryId: number) =>
    unwrap<{ mandatory: boolean; list: { brand_id: number; name: string }[] }>(
      apiClient.get(`${BASE}/categories/${categoryId}/brands`, SLOW),
    ),
  logistics: () => unwrap<{ logistic_id: number; name: string }[]>(apiClient.get(`${BASE}/logistics`, SLOW)),
  draft: (productId: number) => unwrap<ShopeeDraft>(apiClient.get(`${BASE}/products/${productId}`)),
  publish: (productId: number, payload: ShopeePublishPayload) =>
    unwrap<ShopeePublishResult>(apiClient.post(`${BASE}/products/${productId}/publish`, payload, SLOW)),
};
