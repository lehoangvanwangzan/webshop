export interface Settings {
  store_name: string;
  store_email: string;
  store_phone: string;
  store_website: string;
  store_address: string;
  store_description: string;
  shipping_fee: number;
  free_shipping_threshold: number;
  low_stock_threshold: number;
  notify_order_email: boolean;
  notify_admin_new_order: boolean;
  admin_notify_email: string;
}

export type PublicSettings = Pick<
  Settings,
  | 'store_name'
  | 'store_email'
  | 'store_phone'
  | 'store_website'
  | 'store_address'
  | 'store_description'
  | 'shipping_fee'
  | 'free_shipping_threshold'
>;

export interface PaymentMethod {
  id: number;
  method_code: string;
  method_name: string;
  provider: string | null;
  is_active: boolean;
  /** Cổng online đã điền thông tin kết nối trong .env chưa */
  is_configured: boolean;
}
