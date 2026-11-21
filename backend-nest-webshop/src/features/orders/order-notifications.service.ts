import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MailService } from '@core/mail/mail.service';
import {
  layout,
  button,
  esc,
  orderSummary,
  formatVnd,
  OrderEmailData,
} from '@core/mail/mail-templates';
import { SettingsService } from '@features/settings/settings.service';
import type { OrderStatus } from './entities/order.entity';

type OrderForEmail = Omit<OrderEmailData, 'payment_method' | 'created_at'> & {
  created_at: Date | string;
  shipment?: { provider_name: string | null; tracking_number: string } | null;
  id: number;
  status: OrderStatus;
  payment: { method_name: string | null } | null;
};

/** Lời nhắn theo trạng thái mới gửi cho khách */
const STATUS_MESSAGES: Partial<Record<OrderStatus, string>> = {
  confirmed: 'Cửa hàng đã xác nhận đơn hàng của bạn và sẽ sớm chuẩn bị hàng.',
  processing: 'Đơn hàng của bạn đang được đóng gói.',
  shipped:
    'Đơn hàng đã được giao cho đơn vị vận chuyển. Vui lòng để ý điện thoại để nhận hàng.',
  delivered:
    'Đơn hàng đã giao thành công. Cảm ơn bạn đã mua sắm! Hãy để lại đánh giá để giúp những khách hàng khác nhé.',
  cancelled:
    'Đơn hàng của bạn đã bị huỷ. Nếu có thắc mắc, vui lòng liên hệ hotline của cửa hàng.',
  refunded: 'Đơn hàng của bạn đã được hoàn tiền.',
};

/** Email thông báo đơn hàng — bật / tắt trong Cài đặt → Thông báo. Luôn gửi nền, không chặn nghiệp vụ. */
@Injectable()
export class OrderNotificationsService {
  constructor(
    private readonly mail: MailService,
    private readonly settings: SettingsService,
    private readonly config: ConfigService,
  ) {}

  async orderPlaced(
    order: OrderForEmail,
    customer: { email: string; full_name: string },
  ) {
    const s = await this.settings.getAll();
    const data = this.toEmailData(order);

    if (s.notify_order_email) {
      this.mail.sendInBackground({
        to: customer.email,
        subject: `[${s.store_name}] Xác nhận đặt hàng ${order.order_number}`,
        html: layout(
          s,
          'Cảm ơn bạn đã đặt hàng!',
          `<p>Xin chào ${esc(customer.full_name)},</p>
           <p>Chúng tôi đã nhận được đơn hàng của bạn và sẽ liên hệ xác nhận trong thời gian sớm nhất.</p>
           ${orderSummary(data)}
           ${button(this.orderUrl(order.id), 'Xem đơn hàng')}`,
        ),
      });
    }

    if (s.notify_admin_new_order && s.admin_notify_email) {
      this.mail.sendInBackground({
        to: s.admin_notify_email,
        subject: `[${s.store_name}] Đơn mới ${order.order_number} — ${formatVnd(order.total_amount)}`,
        html: layout(
          s,
          'Có đơn hàng mới',
          `<p>Khách hàng <b>${esc(customer.full_name)}</b> (${esc(customer.email)}) vừa đặt đơn.</p>
           ${orderSummary(data)}
           ${button(`${this.frontendUrl()}/admin/orders`, 'Xử lý đơn hàng')}`,
        ),
      });
    }
  }

  async statusChanged(
    order: OrderForEmail,
    customer: { email: string; full_name: string } | null,
  ) {
    const s = await this.settings.getAll();
    if (!s.notify_order_email || !customer?.email) return;

    this.mail.sendInBackground({
      to: customer.email,
      subject: `[${s.store_name}] Đơn hàng ${order.order_number}: ${order.status_label}`,
      html: layout(
        s,
        `Đơn hàng ${order.order_number} — ${order.status_label}`,
        `<p>Xin chào ${esc(customer.full_name)},</p>
         <p>${esc(STATUS_MESSAGES[order.status] ?? `Trạng thái đơn hàng đã chuyển sang "${order.status_label}".`)}</p>
         ${
           order.status === 'shipped' && order.shipment
             ? `<p>Đơn vị vận chuyển: <b>${esc(order.shipment.provider_name)}</b><br>Mã vận đơn: <b>${esc(order.shipment.tracking_number)}</b></p>`
             : ''
         }
         ${orderSummary(this.toEmailData(order))}
         ${button(this.orderUrl(order.id), 'Xem chi tiết đơn hàng')}`,
      ),
    });
  }

  private toEmailData(order: OrderForEmail): OrderEmailData {
    return {
      ...order,
      created_at: new Date(order.created_at),
      payment_method: order.payment?.method_name ?? null,
    };
  }

  private frontendUrl() {
    return this.config
      .get<string>('FRONTEND_URL', 'http://localhost:5173')
      .replace(/\/$/, '');
  }

  private orderUrl(orderId: number) {
    return `${this.frontendUrl()}/orders/${orderId}`;
  }
}
