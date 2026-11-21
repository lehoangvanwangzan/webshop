import { Controller, Get, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { PaymentsService } from './payments.service';

/**
 * Kết quả thanh toán VNPay — không cần đăng nhập vì dữ liệu được xác thực bằng chữ ký HMAC.
 * - return: trang /payment/vnpay-return của frontend chuyển nguyên query string sang đây
 * - ipn: VNPay server gọi trực tiếp (cấu hình URL IPN trong trang quản trị merchant VNPay)
 */
@Controller('payments/vnpay')
export class PaymentResultController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get('return')
  async vnpayReturn(@Query() query: Record<string, string>) {
    const { status, message, order_id, order_number } =
      await this.paymentsService.handleVnpayResult(query);
    // Không trả rspCode (mã nội bộ cho IPN)
    return { status, message, order_id, order_number };
  }

  /**
   * VNPay yêu cầu body đúng dạng { RspCode, Message } — dùng @Res() để bỏ qua
   * TransformInterceptor (vốn bọc mọi response thành { success, data }).
   */
  @Get('ipn')
  async vnpayIpn(@Query() query: Record<string, string>, @Res() res: Response) {
    const { rspCode, message } =
      await this.paymentsService.handleVnpayResult(query);
    res.status(200).json({
      RspCode: rspCode,
      Message: rspCode === '00' ? 'Confirm Success' : message,
    });
  }
}
