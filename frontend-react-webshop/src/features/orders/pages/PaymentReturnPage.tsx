import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Button, Result, Spin } from 'antd';
import { useQueryClient } from '@tanstack/react-query';
import { ROUTES } from '@routes/routes';
import { COLORS } from '@shared/constants/colors';
import { ordersApi, type PaymentResult } from '../api/orders.api';

/** VNPay chuyển khách về đây kèm kết quả trên URL — gửi nguyên query sang backend để xác minh chữ ký */
export function PaymentReturnPage() {
  const { search } = useLocation();
  const qc = useQueryClient();
  const [result, setResult] = useState<PaymentResult | null>(null);
  const [error, setError] = useState(false);
  const verified = useRef(false);

  useEffect(() => {
    if (verified.current) return; // StrictMode gọi effect 2 lần
    verified.current = true;
    ordersApi
      .verifyVnpayReturn(search)
      .then((r) => {
        setResult(r);
        qc.invalidateQueries({ queryKey: ['my-orders'] });
        qc.invalidateQueries({ queryKey: ['my-order'] });
      })
      .catch(() => setError(true));
  }, [search, qc]);

  if (!result && !error) {
    return (
      <div className="py-24 text-center">
        <Spin size="large" />
        <p className="text-gray-500 mt-4">Đang xác nhận kết quả thanh toán...</p>
      </div>
    );
  }

  const orderLink = result?.order_id ? ROUTES.ORDER_DETAIL.replace(':id', String(result.order_id)) : ROUTES.ORDERS;

  if (error || result?.status === 'invalid') {
    return (
      <Result
        status="warning"
        title="Không xác nhận được kết quả thanh toán"
        subTitle={result?.message ?? 'Vui lòng kiểm tra lại đơn hàng hoặc liên hệ cửa hàng.'}
        extra={<Link to={orderLink}><Button type="primary" style={{ background: COLORS.primary }}>Xem đơn hàng</Button></Link>}
      />
    );
  }

  const success = result!.status === 'success';
  return (
    <Result
      status={success ? 'success' : 'error'}
      title={success ? 'Thanh toán thành công!' : 'Thanh toán chưa thành công'}
      subTitle={
        success
          ? `Đơn hàng ${result!.order_number} đã được thanh toán. Cửa hàng sẽ sớm xác nhận và giao hàng cho bạn.`
          : `${result!.message}. Đơn hàng ${result!.order_number} vẫn được giữ — bạn có thể thanh toán lại trong trang chi tiết đơn.`
      }
      extra={[
        <Link key="order" to={orderLink}>
          <Button type="primary" style={{ background: COLORS.primary }}>
            {success ? 'Xem đơn hàng' : 'Thanh toán lại'}
          </Button>
        </Link>,
        <Link key="home" to={ROUTES.HOME}><Button>Tiếp tục mua sắm</Button></Link>,
      ]}
    />
  );
}
