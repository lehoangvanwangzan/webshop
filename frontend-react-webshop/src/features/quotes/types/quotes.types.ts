export type QuoteStatus = 'pending' | 'quoted' | 'ordered' | 'rejected' | 'expired';

export interface QuoteItem {
  id: number;
  product_id: number;
  quantity: number;
  note: string | null;
  /** null khi cửa hàng chưa báo giá */
  unit_price: number | null;
  line_total: number | null;
  product: {
    id: number;
    name: string;
    slug: string;
    sku: string;
    image_url: string | null;
    warranty_months: number;
    /** Chỉ admin: giá niêm yết & tồn kho hiện tại */
    list_price?: number;
    stock?: number;
  } | null;
}

export interface Quote {
  /** Chỉ có ở API admin */
  id?: number;
  quote_number: string;
  access_token: string;
  status: QuoteStatus;
  status_label: string;
  contact_name: string;
  company_name: string | null;
  tax_code: string | null;
  email: string;
  phone: string;
  note: string | null;
  admin_note: string | null;
  subtotal: number | null;
  valid_until: string | null;
  quoted_at: string | null;
  order_id: number | null;
  created_at: string;
  items: QuoteItem[];
}

export interface MyQuote {
  quote_number: string;
  access_token: string;
  status: QuoteStatus;
  status_label: string;
  item_count: number;
  subtotal: number | null;
  valid_until: string | null;
  order_id: number | null;
  created_at: string;
}

export interface AdminQuoteRow {
  id: number;
  quote_number: string;
  status: Exclude<QuoteStatus, 'expired'>;
  status_label: string;
  is_expired: boolean;
  contact_name: string;
  company_name: string | null;
  email: string;
  phone: string;
  item_count: number;
  subtotal: number;
  valid_until: string | null;
  order_id: number | null;
  created_at: string;
}

export interface CreateQuotePayload {
  items: { product_id: number; quantity: number; note?: string }[];
  contact_name: string;
  email: string;
  phone: string;
  company_name?: string;
  tax_code?: string;
  note?: string;
}

export interface SendQuotePayload {
  prices: { item_id: number; unit_price: number }[];
  valid_until: string;
  admin_note?: string;
}

export const QUOTE_STATUS_COLOR: Record<QuoteStatus, string> = {
  pending: 'gold',
  quoted: 'blue',
  ordered: 'green',
  rejected: 'red',
  expired: 'default',
};
