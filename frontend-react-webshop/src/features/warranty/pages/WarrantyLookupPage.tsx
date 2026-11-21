import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Breadcrumb, Button, Input, Spin } from 'antd';
import { HomeOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { ROUTES } from '@routes/routes';
import { COLORS } from '@shared/constants/colors';
import { Seo } from '@shared/components/Seo';
import { getApiErrorMessage } from '@features/cart/hooks/useCart';
import { resolveProductImageUrl } from '@features/products/api/products.api';
import { productPath } from '@features/products/utils/productPath';
import { usePublicSettings } from '@features/settings/hooks/useSettings';
import { warrantyApi, type WarrantyLookup } from '../api/warranty.api';

const formatDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('vi-VN') : '—');

const STATUS: Record<WarrantyLookup['status'], { label: string; color: string; bg: string }> = {
  active: { label: 'Còn bảo hành', color: '#15803d', bg: '#f0fdf4' },
  expired: { label: 'Đã hết hạn bảo hành', color: '#b91c1c', bg: '#fef2f2' },
  pending: { label: 'Chưa kích hoạt — bảo hành tính từ ngày nhận hàng', color: '#b45309', bg: '#fffbeb' },
};

/** Tra cứu bảo hành theo số serial — công khai */
export function WarrantyLookupPage() {
  const [params, setParams] = useSearchParams();
  const serial = params.get('serial')?.trim() ?? '';
  const [input, setInput] = useState(serial);
  const { data: store } = usePublicSettings();

  const { data, isFetching, error } = useQuery({
    queryKey: ['warranty', serial],
    queryFn: () => warrantyApi.lookup(serial),
    enabled: serial.length >= 3,
    retry: false,
  });

  const submit = () => {
    const v = input.trim();
    if (v) setParams({ serial: v });
  };

  const status = data ? STATUS[data.status] : null;

  return (
    <div className="py-4 max-w-2xl">
      <Seo title="Tra cứu bảo hành" description="Nhập số serial in trên thiết bị để xem thời hạn bảo hành." path={ROUTES.WARRANTY} />
      <Breadcrumb
        style={{ marginBottom: 16, fontSize: 13 }}
        items={[
          { title: <Link to={ROUTES.HOME}><HomeOutlined /> Trang chủ</Link> },
          { title: <span className="text-gray-500">Tra cứu bảo hành</span> },
        ]}
      />
      <h1 className="text-2xl font-bold text-gray-800 mb-2">Tra cứu bảo hành</h1>
      <p className="text-gray-500 mb-5">
        Nhập số serial (S/N) in trên tem dán ở thiết bị hoặc trên vỏ hộp.
      </p>

      <form
        className="flex gap-2 mb-6"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Input
          size="large"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="VD: RG-EW6000-SN001"
          aria-label="Số serial"
          className="font-mono"
          maxLength={100}
        />
        <Button size="large" type="primary" htmlType="submit" style={{ background: COLORS.primary }} loading={isFetching}>
          Tra cứu
        </Button>
      </form>

      {isFetching && !data && <div className="py-10 flex justify-center"><Spin /></div>}

      {error && !isFetching && (
        <div className="rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700" role="alert">
          {getApiErrorMessage(error, 'Không tra cứu được. Vui lòng thử lại.')}
        </div>
      )}

      {data && status && (
        <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
          <div className="px-5 py-3 flex items-center gap-2 font-semibold" style={{ background: status.bg, color: status.color }}>
            <SafetyCertificateOutlined /> {status.label}
            {data.status === 'active' && <span className="font-normal">· còn {data.days_left} ngày</span>}
          </div>
          <div className="p-5 flex gap-4">
            {data.product && (
              <img
                src={data.product.image_url ? resolveProductImageUrl(data.product.image_url) : '/placeholder.png'}
                alt=""
                className="w-20 h-20 object-contain border border-gray-100 rounded-lg shrink-0"
              />
            )}
            <div className="min-w-0 flex-1">
              {data.product && (
                <Link to={productPath(data.product)} className="font-semibold text-gray-800 hover:text-red-600 line-clamp-2">
                  {data.product.name}
                </Link>
              )}
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm mt-3 mb-0">
                <dt className="text-gray-500">Serial</dt>
                <dd className="font-mono m-0">{data.serial}</dd>
                <dt className="text-gray-500">Thời hạn</dt>
                <dd className="m-0">{data.warranty_months} tháng</dd>
                <dt className="text-gray-500">Bắt đầu</dt>
                <dd className="m-0">{formatDate(data.start_date)}</dd>
                <dt className="text-gray-500">Hết hạn</dt>
                <dd className="m-0 font-semibold">{formatDate(data.end_date)}</dd>
              </dl>
            </div>
          </div>
          <p className="px-5 pb-5 m-0 text-sm text-gray-500">
            Cần bảo hành? Gọi {store?.store_phone ?? 'hotline'} và đọc số serial cho nhân viên.
          </p>
        </div>
      )}
    </div>
  );
}
