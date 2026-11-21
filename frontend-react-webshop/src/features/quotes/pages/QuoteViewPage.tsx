import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Spin, Tag } from 'antd';
import { PrinterOutlined, ShoppingCartOutlined } from '@ant-design/icons';
import { ROUTES } from '@routes/routes';
import { COLORS } from '@shared/constants/colors';
import { Seo } from '@shared/components/Seo';
import { getApiErrorMessage } from '@features/cart/hooks/useCart';
import { formatPrice, formatDateTime } from '@features/orders/constants/orderStatus';
import { productPath } from '@features/products/utils/productPath';
import { usePublicSettings } from '@features/settings/hooks/useSettings';
import { quotesApi } from '../api/quotes.api';
import { QUOTE_STATUS_COLOR } from '../types/quotes.types';

const formatDate = (d: string | null) => (d ? new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString('vi-VN') : '—');

/** Xem báo giá qua link bí mật (gửi trong email) — in / lưu PDF được, đặt hàng theo giá đã báo */
export function QuoteViewPage() {
  const { token = '' } = useParams<{ token: string }>();
  const { data: store } = usePublicSettings();
  const { data: quote, isLoading, error } = useQuery({
    queryKey: ['quote-view', token],
    queryFn: () => quotesApi.findByToken(token),
    retry: false,
  });

  if (isLoading) return <div className="py-24 flex justify-center"><Spin size="large" /></div>;
  if (error || !quote) {
    return (
      <div className="py-16 max-w-xl mx-auto">
        <Alert type="error" showIcon message={getApiErrorMessage(error, 'Không tìm thấy báo giá')} />
      </div>
    );
  }

  const priced = quote.subtotal != null;

  return (
    <div className="py-6 quote-print">
      <Seo title={`Báo giá ${quote.quote_number}`} noindex />

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 print:hidden">
        <Link to={ROUTES.MY_QUOTES} className="text-sm text-gray-600 hover:text-red-600">← Báo giá của tôi</Link>
        <div className="flex gap-2">
          <Button icon={<PrinterOutlined />} onClick={() => window.print()}>In / Lưu PDF</Button>
          {quote.status === 'quoted' && (
            <Link to={`${ROUTES.CHECKOUT}?quote=${quote.access_token}`}>
              <Button type="primary" icon={<ShoppingCartOutlined />} style={{ background: COLORS.primary }}>
                Đặt hàng theo báo giá
              </Button>
            </Link>
          )}
        </div>
      </div>

      <article className="bg-white rounded-xl border border-gray-200 p-6 md:p-8 print:border-0 print:p-0">
        <header className="flex flex-wrap justify-between gap-4 border-b border-gray-200 pb-5 mb-5">
          <div>
            <div className="text-lg font-bold" style={{ color: COLORS.primary }}>{store?.store_name}</div>
            <div className="text-sm text-gray-500">
              {store?.store_address && <div>{store.store_address}</div>}
              {[store?.store_phone, store?.store_email].filter(Boolean).join(' · ')}
            </div>
          </div>
          <div className="text-right">
            <h1 className="text-2xl font-bold text-gray-800 m-0">BÁO GIÁ</h1>
            <div className="font-mono text-sm text-gray-600">{quote.quote_number}</div>
            <div className="mt-1 print:hidden">
              <Tag color={QUOTE_STATUS_COLOR[quote.status]}>{quote.status_label}</Tag>
            </div>
          </div>
        </header>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm mb-5">
          <div>
            <div className="text-gray-500 mb-1">Kính gửi</div>
            <div className="font-semibold text-gray-800">{quote.company_name || quote.contact_name}</div>
            {quote.company_name && <div>Người liên hệ: {quote.contact_name}</div>}
            {quote.tax_code && <div>MST: {quote.tax_code}</div>}
            <div>{quote.phone} · {quote.email}</div>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 m-0 sm:justify-self-end">
            <dt className="text-gray-500">Ngày yêu cầu</dt>
            <dd className="m-0">{formatDateTime(quote.created_at)}</dd>
            {quote.quoted_at && (<><dt className="text-gray-500">Ngày báo giá</dt><dd className="m-0">{formatDateTime(quote.quoted_at)}</dd></>)}
            {quote.valid_until && (<><dt className="text-gray-500">Hiệu lực đến</dt><dd className="m-0 font-semibold">{formatDate(quote.valid_until)}</dd></>)}
          </dl>
        </div>

        {quote.status === 'pending' && (
          <Alert className="mb-4 print:hidden" type="info" showIcon message="Cửa hàng đang chuẩn bị báo giá. Bạn sẽ nhận email khi có giá." />
        )}
        {quote.status === 'expired' && (
          <Alert className="mb-4 print:hidden" type="warning" showIcon message="Báo giá đã hết hiệu lực. Vui lòng gửi yêu cầu mới hoặc liên hệ cửa hàng." />
        )}
        {quote.status === 'ordered' && quote.order_id && (
          <Alert
            className="mb-4 print:hidden"
            type="success"
            showIcon
            message={<>Đã đặt hàng theo báo giá này. <Link to={ROUTES.ORDER_DETAIL.replace(':id', String(quote.order_id))}>Xem đơn hàng</Link></>}
          />
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-gray-50 text-gray-600">
                <th className="text-left p-2 w-8">#</th>
                <th className="text-left p-2">Sản phẩm</th>
                <th className="text-center p-2 w-16">SL</th>
                <th className="text-center p-2 w-20">BH</th>
                {priced && <th className="text-right p-2 w-32">Đơn giá</th>}
                {priced && <th className="text-right p-2 w-36">Thành tiền</th>}
              </tr>
            </thead>
            <tbody>
              {quote.items.map((item, idx) => (
                <tr key={item.id} className="border-b border-gray-100 align-top">
                  <td className="p-2 text-gray-400">{idx + 1}</td>
                  <td className="p-2">
                    {item.product ? (
                      <Link to={productPath(item.product)} className="font-medium text-gray-800 hover:text-red-600">{item.product.name}</Link>
                    ) : `#${item.product_id}`}
                    <div className="text-xs text-gray-400">{item.product?.sku}</div>
                    {item.note && <div className="text-xs text-gray-500 italic">{item.note}</div>}
                  </td>
                  <td className="p-2 text-center">{item.quantity}</td>
                  <td className="p-2 text-center text-gray-600">{item.product?.warranty_months ? `${item.product.warranty_months} th` : '—'}</td>
                  {priced && <td className="p-2 text-right whitespace-nowrap">{item.unit_price != null ? formatPrice(item.unit_price) : '—'}</td>}
                  {priced && <td className="p-2 text-right whitespace-nowrap font-medium">{item.line_total != null ? formatPrice(item.line_total) : '—'}</td>}
                </tr>
              ))}
            </tbody>
            {priced && (
              <tfoot>
                <tr>
                  <td colSpan={5} className="p-2 text-right font-semibold">Tạm tính</td>
                  <td className="p-2 text-right font-bold whitespace-nowrap" style={{ color: COLORS.primary }}>{formatPrice(quote.subtotal!)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        {priced && <p className="text-xs text-gray-500 mt-2">Chưa bao gồm phí vận chuyển (tính khi đặt hàng).</p>}

        {quote.note && (
          <section className="mt-5 text-sm">
            <h2 className="font-semibold text-gray-700 text-sm mb-1">Yêu cầu của khách</h2>
            <p className="whitespace-pre-line text-gray-600 m-0">{quote.note}</p>
          </section>
        )}
        {quote.admin_note && (
          <section className="mt-5 text-sm">
            <h2 className="font-semibold text-gray-700 text-sm mb-1">Ghi chú của cửa hàng</h2>
            <p className="whitespace-pre-line text-gray-600 m-0">{quote.admin_note}</p>
          </section>
        )}
      </article>
    </div>
  );
}
