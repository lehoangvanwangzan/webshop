import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Empty, Spin, Tag } from 'antd';
import { FileTextOutlined } from '@ant-design/icons';
import { ROUTES } from '@routes/routes';
import { COLORS } from '@shared/constants/colors';
import { Seo } from '@shared/components/Seo';
import { useAuthStore } from '@features/auth/stores/auth.store';
import { formatDateTime, formatPrice } from '@features/orders/constants/orderStatus';
import { quotesApi } from '../api/quotes.api';
import { QUOTE_STATUS_COLOR } from '../types/quotes.types';

/** Các yêu cầu báo giá gửi khi đã đăng nhập */
export function MyQuotesPage() {
  const userId = useAuthStore((s) => s.user?.id);
  const { data, isLoading } = useQuery({ queryKey: ['my-quotes', userId], queryFn: quotesApi.findMine });

  return (
    <div className="py-6">
      <Seo title="Báo giá của tôi" noindex />
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h1 className="text-xl font-bold text-gray-800 m-0">Báo giá của tôi</h1>
        <Link to={ROUTES.QUOTE_REQUEST}>
          <Button icon={<FileTextOutlined />}>Yêu cầu báo giá mới</Button>
        </Link>
      </div>

      {isLoading ? (
        <div className="py-16 flex justify-center"><Spin /></div>
      ) : !data?.length ? (
        <div className="py-12 bg-white rounded-xl border border-gray-100">
          <Empty description="Bạn chưa gửi yêu cầu báo giá nào">
            <Link to={ROUTES.PRODUCTS}><Button type="primary" style={{ background: COLORS.primary }}>Xem sản phẩm</Button></Link>
          </Empty>
        </div>
      ) : (
        <ul className="bg-white rounded-xl border border-gray-100 divide-y divide-gray-100 list-none p-0 m-0">
          {data.map((q) => (
            <li key={q.access_token}>
              <Link
                to={ROUTES.QUOTE_VIEW.replace(':token', q.access_token)}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 p-4 hover:bg-gray-50 text-gray-800"
              >
                <span className="font-mono font-semibold">{q.quote_number}</span>
                <Tag color={QUOTE_STATUS_COLOR[q.status]} className="m-0">{q.status_label}</Tag>
                <span className="text-sm text-gray-500">{q.item_count} sản phẩm · {formatDateTime(q.created_at)}</span>
                <span className="ml-auto font-semibold" style={{ color: COLORS.primary }}>
                  {q.subtotal != null ? formatPrice(q.subtotal) : ''}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
