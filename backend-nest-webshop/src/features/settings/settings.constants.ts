/**
 * Danh sách cấu hình hợp lệ + giá trị mặc định (dùng khi DB chưa có bản ghi).
 * public = true → trả về cho khách qua GET /settings/public (footer, trang sản phẩm, checkout).
 */
export const SETTING_DEFS = {
  // Cấu hình chung
  store_name: {
    type: 'string',
    default: 'Hoàng Văn',
    public: true,
    description: 'Tên cửa hàng',
  },
  store_email: {
    type: 'string',
    default: 'sales@hoangvan.vn',
    public: true,
    description: 'Email liên hệ',
  },
  store_phone: {
    type: 'string',
    default: '0934.666.003',
    public: true,
    description: 'Hotline',
  },
  store_website: {
    type: 'string',
    default: '',
    public: true,
    description: 'Website',
  },
  store_address: {
    type: 'string',
    default: 'Hà Nội & Hồ Chí Minh',
    public: true,
    description: 'Địa chỉ',
  },
  store_description: {
    type: 'string',
    default: 'Giải pháp công nghệ toàn diện cho doanh nghiệp và cá nhân.',
    public: true,
    description: 'Mô tả cửa hàng',
  },

  // Đơn hàng & vận chuyển
  shipping_fee: {
    type: 'number',
    default: 30_000,
    public: true,
    description: 'Phí giao hàng tiêu chuẩn',
  },
  free_shipping_threshold: {
    type: 'number',
    default: 2_000_000,
    public: true,
    description: 'Miễn phí vận chuyển cho đơn từ (0 = luôn tính phí)',
  },
  low_stock_threshold: {
    type: 'number',
    default: 5,
    public: false,
    description: 'Ngưỡng cảnh báo sắp hết hàng',
  },

  // Thông báo
  notify_order_email: {
    type: 'boolean',
    default: true,
    public: false,
    description: 'Gửi email cho khách khi đặt hàng / đơn đổi trạng thái',
  },
  notify_admin_new_order: {
    type: 'boolean',
    default: true,
    public: false,
    description: 'Gửi email cho quản trị khi có đơn mới',
  },
  admin_notify_email: {
    type: 'string',
    default: '',
    public: false,
    description: 'Email nhận thông báo quản trị',
  },
} as const;

export type SettingKey = keyof typeof SETTING_DEFS;

type ValueOf<T extends 'string' | 'number' | 'boolean'> = T extends 'number'
  ? number
  : T extends 'boolean'
    ? boolean
    : string;

export type SettingsMap = {
  [K in SettingKey]: ValueOf<(typeof SETTING_DEFS)[K]['type']>;
};

export const SETTING_KEYS = Object.keys(SETTING_DEFS) as SettingKey[];
