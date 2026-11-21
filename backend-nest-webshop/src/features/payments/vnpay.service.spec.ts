import * as crypto from 'crypto';
import { ConfigService } from '@nestjs/config';
import { VnpayService } from './vnpay.service';

const SECRET = 'test-secret';

const makeService = (
  env: Record<string, string> = {
    VNP_TMN_CODE: 'TESTCODE',
    VNP_HASH_SECRET: SECRET,
  },
) => new VnpayService(new ConfigService(env));

/** Ký độc lập theo đặc tả VNPay để mô phỏng dữ liệu VNPay gửi về */
const signLikeVnpay = (params: Record<string, string>) => {
  const data = Object.keys(params)
    .sort()
    .map(
      (k) =>
        `${encodeURIComponent(k)}=${encodeURIComponent(params[k]).replace(/%20/g, '+')}`,
    )
    .join('&');
  return crypto
    .createHmac('sha512', SECRET)
    .update(data, 'utf-8')
    .digest('hex');
};

describe('VnpayService', () => {
  it('chỉ coi là đã cấu hình khi có đủ mã merchant và secret', () => {
    expect(makeService().isConfigured).toBe(true);
    expect(makeService({ VNP_TMN_CODE: 'X' }).isConfigured).toBe(false);
  });

  describe('createPaymentUrl', () => {
    const url = new URL(
      makeService().createPaymentUrl({
        txnRef: 'WS2611031234',
        amount: 1_030_000,
        orderInfo: 'Thanh toán đơn hàng WS-1',
        ipAddr: '::1',
      }),
    );
    const params = Object.fromEntries(url.searchParams);

    it('nhân số tiền với 100 như VNPay yêu cầu', () => {
      expect(params.vnp_Amount).toBe('103000000');
    });

    it('bỏ dấu tiếng Việt trong OrderInfo và đổi IPv6 localhost sang IPv4', () => {
      expect(params.vnp_OrderInfo).toBe('Thanh toan don hang WS-1');
      expect(params.vnp_IpAddr).toBe('127.0.0.1');
    });

    it('ký đúng chuẩn: chữ ký khớp với cách VNPay tự tính', () => {
      const { vnp_SecureHash, ...rest } = params;
      expect(vnp_SecureHash).toBe(signLikeVnpay(rest));
    });
  });

  describe('verify', () => {
    const returned = {
      vnp_Amount: '103000000',
      vnp_ResponseCode: '00',
      vnp_TransactionStatus: '00',
      vnp_TxnRef: 'WS2611031234',
      vnp_TransactionNo: '14000000',
      vnp_OrderInfo: 'Thanh toan don hang WS-1',
    };

    it('chấp nhận dữ liệu có chữ ký hợp lệ và đọc đúng kết quả', () => {
      const result = makeService().verify({
        ...returned,
        vnp_SecureHash: signLikeVnpay(returned),
      });
      expect(result).toMatchObject({
        valid: true,
        success: true,
        amount: 1_030_000,
        txnRef: 'WS2611031234',
      });
    });

    it('từ chối khi dữ liệu bị sửa sau khi ký (VD: đổi số tiền)', () => {
      const hash = signLikeVnpay(returned);
      const result = makeService().verify({
        ...returned,
        vnp_Amount: '100',
        vnp_SecureHash: hash,
      });
      expect(result.valid).toBe(false);
    });

    it('từ chối khi thiếu chữ ký', () => {
      expect(makeService().verify(returned).valid).toBe(false);
    });

    it('chữ ký hợp lệ nhưng mã phản hồi khác 00 → giao dịch thất bại', () => {
      const failed = {
        ...returned,
        vnp_ResponseCode: '24',
        vnp_TransactionStatus: '02',
      };
      const result = makeService().verify({
        ...failed,
        vnp_SecureHash: signLikeVnpay(failed),
      });
      expect(result).toMatchObject({
        valid: true,
        success: false,
        responseCode: '24',
      });
    });
  });
});
