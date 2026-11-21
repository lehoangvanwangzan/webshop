import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

const SANDBOX_URL = 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html';
/** Link thanh toán hết hạn sau 15 phút */
const EXPIRE_MINUTES = 15;

export interface VnpayResult {
  /** Chữ ký hợp lệ (dữ liệu đúng là do VNPay gửi) */
  valid: boolean;
  txnRef: string;
  /** Số tiền VND (đã chia 100) */
  amount: number;
  success: boolean;
  responseCode: string;
  transactionNo: string | null;
  bankCode: string | null;
}

/** Mã lỗi VNPay hay gặp → thông báo tiếng Việt */
const RESPONSE_MESSAGES: Record<string, string> = {
  '00': 'Giao dịch thành công',
  '07': 'Giao dịch bị nghi ngờ gian lận',
  '09': 'Thẻ/Tài khoản chưa đăng ký Internet Banking',
  '10': 'Xác thực thông tin thẻ/tài khoản sai quá 3 lần',
  '11': 'Đã hết hạn chờ thanh toán',
  '12': 'Thẻ/Tài khoản bị khoá',
  '13': 'Nhập sai mật khẩu xác thực (OTP)',
  '24': 'Bạn đã huỷ giao dịch',
  '51': 'Tài khoản không đủ số dư',
  '65': 'Tài khoản vượt quá hạn mức giao dịch trong ngày',
  '75': 'Ngân hàng thanh toán đang bảo trì',
  '79': 'Nhập sai mật khẩu thanh toán quá số lần quy định',
};

export const vnpayMessage = (code: string) =>
  RESPONSE_MESSAGES[code] ?? `Giao dịch không thành công (mã ${code})`;

/** yyyyMMddHHmmss theo giờ Việt Nam (GMT+7) như VNPay yêu cầu */
const vnDate = (d: Date) => {
  const t = new Date(d.getTime() + 7 * 3_600_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${t.getUTCFullYear()}${p(t.getUTCMonth() + 1)}${p(t.getUTCDate())}${p(t.getUTCHours())}${p(t.getUTCMinutes())}${p(t.getUTCSeconds())}`;
};

/** VNPay cần IPv4: "::1" → 127.0.0.1, "::ffff:1.2.3.4" → 1.2.3.4 */
const normalizeIp = (ip: string) => {
  if (!ip || ip === '::1') return '127.0.0.1';
  return ip.startsWith('::ffff:') ? ip.slice(7) : ip;
};

/** Chuỗi ký theo chuẩn VNPay: sắp xếp key, encode giá trị, khoảng trắng → "+" */
const buildSignData = (params: Record<string, string>) =>
  Object.keys(params)
    .sort()
    .map(
      (k) =>
        `${encodeURIComponent(k)}=${encodeURIComponent(params[k]).replace(/%20/g, '+')}`,
    )
    .join('&');

/**
 * Cổng VNPay (API v2.1.0). Cấu hình trong .env:
 * VNP_TMN_CODE, VNP_HASH_SECRET, VNP_URL (mặc định sandbox), VNP_RETURN_URL (mặc định FRONTEND_URL/payment/vnpay-return)
 */
@Injectable()
export class VnpayService {
  constructor(private readonly config: ConfigService) {}

  get isConfigured() {
    return !!(
      this.config.get<string>('VNP_TMN_CODE') &&
      this.config.get<string>('VNP_HASH_SECRET')
    );
  }

  createPaymentUrl(data: {
    txnRef: string;
    amount: number;
    orderInfo: string;
    ipAddr: string;
  }) {
    const now = new Date();
    const frontendUrl = this.config
      .get<string>('FRONTEND_URL', 'http://localhost:5173')
      .replace(/\/$/, '');
    const params: Record<string, string> = {
      vnp_Version: '2.1.0',
      vnp_Command: 'pay',
      vnp_TmnCode: this.config.getOrThrow<string>('VNP_TMN_CODE'),
      vnp_Locale: 'vn',
      vnp_CurrCode: 'VND',
      vnp_TxnRef: data.txnRef,
      // Chỉ dùng ký tự không dấu cho OrderInfo (khuyến nghị của VNPay)
      vnp_OrderInfo: data.orderInfo
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D'),
      vnp_OrderType: 'other',
      vnp_Amount: String(Math.round(data.amount) * 100),
      vnp_ReturnUrl:
        this.config.get<string>('VNP_RETURN_URL') ||
        `${frontendUrl}/payment/vnpay-return`,
      vnp_IpAddr: normalizeIp(data.ipAddr),
      vnp_CreateDate: vnDate(now),
      vnp_ExpireDate: vnDate(new Date(now.getTime() + EXPIRE_MINUTES * 60_000)),
    };
    const signData = buildSignData(params);
    const hash = this.sign(signData);
    return `${this.config.get<string>('VNP_URL') || SANDBOX_URL}?${signData}&vnp_SecureHash=${hash}`;
  }

  /** Kiểm tra query VNPay gửi về (return URL / IPN) */
  verify(query: Record<string, string | undefined>): VnpayResult {
    const { vnp_SecureHash, ...rest } = query;
    delete rest.vnp_SecureHashType; // không nằm trong dữ liệu được ký
    const params = Object.fromEntries(
      Object.entries(rest).filter(
        ([k, v]) => k.startsWith('vnp_') && v !== undefined && v !== '',
      ),
    ) as Record<string, string>;
    const expected = this.sign(buildSignData(params));
    const valid =
      !!vnp_SecureHash &&
      vnp_SecureHash.length === expected.length &&
      crypto.timingSafeEqual(
        Buffer.from(vnp_SecureHash.toLowerCase()),
        Buffer.from(expected.toLowerCase()),
      );

    const responseCode = params.vnp_ResponseCode ?? '';
    return {
      valid,
      txnRef: params.vnp_TxnRef ?? '',
      amount: Number(params.vnp_Amount ?? 0) / 100,
      success:
        responseCode === '00' &&
        (params.vnp_TransactionStatus ?? '00') === '00',
      responseCode,
      transactionNo: params.vnp_TransactionNo ?? null,
      bankCode: params.vnp_BankCode ?? null,
    };
  }

  private sign(data: string) {
    return crypto
      .createHmac('sha512', this.config.getOrThrow<string>('VNP_HASH_SECRET'))
      .update(Buffer.from(data, 'utf-8'))
      .digest('hex');
  }
}
