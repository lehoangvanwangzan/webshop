import { createHmac } from 'crypto';

export type ShopeeEnv = 'test' | 'live';

export const SHOPEE_HOSTS: Record<ShopeeEnv, string> = {
  test: 'https://partner.test-stable.shopeemobile.com',
  live: 'https://partner.shopeemobile.com',
};

/** Trang quản lý sản phẩm trên Kênh Người Bán (để mở nhanh sau khi đăng) */
export const SELLER_CENTRE_ITEM_URL = (itemId: string | number) =>
  `https://banhang.shopee.vn/portal/product/${itemId}`;

export interface ShopeeCredentials {
  partnerId: number;
  partnerKey: string;
  env: ShopeeEnv;
}

export interface ShopAuth {
  shopId: number | string;
  accessToken: string;
}

/** Lỗi do Shopee trả về (error ≠ ""), giữ nguyên mã lỗi để hiển thị */
export class ShopeeApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly requestId?: string,
  ) {
    super(message);
  }
}

/**
 * Chữ ký Shopee Open Platform v2:
 * - API cấp partner: HMAC-SHA256(partner_key, partner_id + path + timestamp)
 * - API cấp shop:    HMAC-SHA256(partner_key, partner_id + path + timestamp + access_token + shop_id)
 * `path` gồm cả tiền tố /api/v2, không gồm host và query.
 */
export function shopeeSign(
  partnerKey: string,
  partnerId: number,
  path: string,
  timestamp: number,
  shop?: ShopAuth,
): string {
  const base = `${partnerId}${path}${timestamp}${shop ? `${shop.accessToken}${shop.shopId}` : ''}`;
  return createHmac('sha256', partnerKey).update(base).digest('hex');
}

const TIMEOUT_MS = 30_000;

export class ShopeeClient {
  constructor(private readonly cred: ShopeeCredentials) {}

  get host() {
    return SHOPEE_HOSTS[this.cred.env];
  }

  /** URL có chữ ký — query gồm partner_id, timestamp, sign (+ access_token, shop_id) */
  signedUrl(path: string, shop?: ShopAuth, extra: Record<string, string | number | undefined> = {}): string {
    const timestamp = Math.floor(Date.now() / 1000);
    const url = new URL(this.host + path);
    url.searchParams.set('partner_id', String(this.cred.partnerId));
    url.searchParams.set('timestamp', String(timestamp));
    url.searchParams.set('sign', shopeeSign(this.cred.partnerKey, this.cred.partnerId, path, timestamp, shop));
    if (shop) {
      url.searchParams.set('access_token', shop.accessToken);
      url.searchParams.set('shop_id', String(shop.shopId));
    }
    for (const [k, v] of Object.entries(extra)) if (v !== undefined) url.searchParams.set(k, String(v));
    return url.toString();
  }

  /** Link để chủ shop đăng nhập Shopee và cấp quyền cho app */
  authUrl(redirect: string): string {
    return this.signedUrl('/api/v2/shop/auth_partner', undefined, { redirect });
  }

  async get<T>(path: string, shop?: ShopAuth, query: Record<string, string | number | undefined> = {}): Promise<T> {
    return this.send<T>(this.signedUrl(path, shop, query), { method: 'GET' });
  }

  async post<T>(path: string, body: unknown, shop?: ShopAuth): Promise<T> {
    return this.send<T>(this.signedUrl(path, shop), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  async postMultipart<T>(path: string, form: FormData, shop?: ShopAuth): Promise<T> {
    return this.send<T>(this.signedUrl(path, shop), { method: 'POST', body: form });
  }

  /* ─── OAuth ─── */

  getToken(code: string, shopId: number) {
    return this.post<TokenResponse>('/api/v2/auth/token/get', {
      code,
      shop_id: shopId,
      partner_id: this.cred.partnerId,
    });
  }

  refreshToken(refreshToken: string, shopId: number) {
    return this.post<TokenResponse>('/api/v2/auth/access_token/get', {
      refresh_token: refreshToken,
      shop_id: shopId,
      partner_id: this.cred.partnerId,
    });
  }

  private async send<T>(url: string, init: RequestInit): Promise<T> {
    let res: Response;
    try {
      res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (e) {
      throw new ShopeeApiError('network_error', `Không kết nối được Shopee: ${(e as Error).message}`);
    }
    const text = await res.text();
    let json: any;
    try {
      json = JSON.parse(text);
    } catch {
      throw new ShopeeApiError(`http_${res.status}`, `Shopee trả về dữ liệu không hợp lệ (HTTP ${res.status})`);
    }
    if (json?.error) {
      throw new ShopeeApiError(String(json.error), String(json.message || json.msg || json.error), json.request_id);
    }
    if (!res.ok) throw new ShopeeApiError(`http_${res.status}`, `Shopee trả lỗi HTTP ${res.status}`, json?.request_id);
    return json as T;
  }
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  /** giây */
  expire_in: number;
  shop_id?: number;
}
