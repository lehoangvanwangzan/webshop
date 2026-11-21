/** Mẫu email HTML đơn giản (inline style để hiển thị đúng trên Gmail / Outlook) */

const esc = (s: string | null | undefined) =>
  (s ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]!,
  );

export const formatVnd = (n: number) =>
  `${Math.round(n).toLocaleString('vi-VN')}đ`;

export interface StoreInfo {
  store_name: string;
  store_phone: string;
  store_email: string;
}

export function layout(store: StoreInfo, title: string, body: string) {
  return `<!doctype html>
<html><body style="margin:0;padding:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#1f2937">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:24px 0">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:8px;overflow:hidden">
        <tr><td style="background:#dc2626;color:#ffffff;padding:16px 24px;font-size:20px;font-weight:bold">${esc(store.store_name)}</td></tr>
        <tr><td style="padding:24px">
          <h2 style="margin:0 0 16px;font-size:18px">${esc(title)}</h2>
          ${body}
        </td></tr>
        <tr><td style="background:#f9fafb;padding:16px 24px;font-size:12px;color:#6b7280">
          ${esc(store.store_name)}${store.store_phone ? ` · Hotline: ${esc(store.store_phone)}` : ''}${store.store_email ? ` · ${esc(store.store_email)}` : ''}<br>
          Đây là email tự động, vui lòng không trả lời trực tiếp.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

export function button(href: string, label: string) {
  return `<p style="margin:24px 0"><a href="${esc(href)}" style="background:#dc2626;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:6px;font-weight:bold;display:inline-block">${esc(label)}</a></p>`;
}

export interface OrderEmailData {
  order_number: string;
  status_label: string;
  created_at: Date;
  subtotal: number;
  shipping_fee: number;
  discount_amount: number;
  total_amount: number;
  payment_method: string | null;
  shipping_address: {
    full_name: string;
    phone: string;
    address: string;
    ward?: string;
    district?: string;
    city: string;
  } | null;
  items: {
    product_name: string;
    quantity: number;
    unit_price: number;
    subtotal: number;
  }[];
  notes?: string | null;
  invoice?: { company_name: string; tax_code: string; company_address: string; email: string } | null;
}

export function orderSummary(o: OrderEmailData) {
  const rows = o.items
    .map(
      (i) => `<tr>
        <td style="padding:8px 0;border-bottom:1px solid #f3f4f6">${esc(i.product_name)}<br><span style="color:#6b7280;font-size:12px">${formatVnd(i.unit_price)} × ${i.quantity}</span></td>
        <td style="padding:8px 0;border-bottom:1px solid #f3f4f6;text-align:right;white-space:nowrap">${formatVnd(i.subtotal)}</td>
      </tr>`,
    )
    .join('');
  const line = (label: string, value: string, bold = false) =>
    `<tr><td style="padding:4px 0;${bold ? 'font-weight:bold' : 'color:#4b5563'}">${label}</td><td style="padding:4px 0;text-align:right;${bold ? 'font-weight:bold;color:#dc2626;font-size:16px' : ''}">${value}</td></tr>`;
  const a = o.shipping_address;
  const address = a
    ? `${esc(a.full_name)} · ${esc(a.phone)}<br>${esc([a.address, a.ward, a.district, a.city].filter(Boolean).join(', '))}`
    : '';

  return `
    <p style="margin:0 0 4px">Mã đơn: <b>${esc(o.order_number)}</b></p>
    <p style="margin:0 0 4px">Trạng thái: <b>${esc(o.status_label)}</b></p>
    <p style="margin:0 0 16px;color:#6b7280;font-size:13px">Đặt lúc ${o.created_at.toLocaleString('vi-VN')}</p>
    <table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">${rows}</table>
    <table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;margin-top:8px">
      ${line('Tạm tính', formatVnd(o.subtotal))}
      ${line('Phí vận chuyển', o.shipping_fee === 0 ? 'Miễn phí' : formatVnd(o.shipping_fee))}
      ${o.discount_amount > 0 ? line('Giảm giá', `-${formatVnd(o.discount_amount)}`) : ''}
      ${line('Tổng cộng', formatVnd(o.total_amount), true)}
    </table>
    ${o.payment_method ? `<p style="margin:16px 0 4px;color:#4b5563">Thanh toán: ${esc(o.payment_method)}</p>` : ''}
    ${address ? `<p style="margin:12px 0 4px;font-weight:bold">Giao đến</p><p style="margin:0;color:#4b5563">${address}</p>` : ''}
    ${o.notes ? `<p style="margin:12px 0 0;color:#4b5563">Ghi chú: ${esc(o.notes)}</p>` : ''}
    ${
      o.invoice
        ? `<p style="margin:12px 0 4px;font-weight:bold">Xuất hoá đơn VAT</p><p style="margin:0;color:#4b5563">${esc(o.invoice.company_name)}<br>MST: ${esc(o.invoice.tax_code)}<br>${esc(o.invoice.company_address)}<br>Gửi hoá đơn tới: ${esc(o.invoice.email)}</p>`
        : ''
    }`;
}

export { esc };
