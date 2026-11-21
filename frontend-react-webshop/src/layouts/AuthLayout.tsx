import { Link, Outlet } from 'react-router';
import { ConfigProvider } from 'antd';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { ROUTES } from '@routes/routes';
import { usePublicSettings } from '@features/settings/hooks/useSettings';
import { NetworkTopology } from './components/NetworkTopology';
import styles from './AuthLayout.module.css';

/** Màu & font riêng cho các trang đăng nhập (đỏ thương hiệu thay cho màu tím mặc định của app) */
const AUTH_THEME = {
  token: {
    colorPrimary: '#dc2626',
    colorPrimaryHover: '#b91c1c',
    colorLink: '#dc2626',
    colorLinkHover: '#b91c1c',
    borderRadius: 8,
    controlHeightLG: 46,
    fontFamily: "'Be Vietnam Pro', system-ui, 'Segoe UI', sans-serif",
  },
};

export function AuthLayout() {
  const { data: store } = usePublicSettings();
  const phone = store?.store_phone || '0934.666.003';
  const storeName = store?.store_name || 'Hoàng Văn';

  return (
    <ConfigProvider theme={AUTH_THEME}>
      <div className={styles.root}>
        <aside className={styles.brandPanel}>
          <Link to={ROUTES.HOME} className={styles.logoChip} aria-label={`${storeName} — về trang chủ`}>
            <img src="/logo.png" alt={storeName} />
          </Link>

          <NetworkTopology />

          <p className={styles.headline}>Thiết bị mạng, bảo mật và lưu trữ chính hãng</p>
          <ul className={styles.benefits}>
            <li>Theo dõi đơn hàng và mã vận đơn của bạn</li>
            <li>Giỏ hàng và sản phẩm yêu thích giữ nguyên trên mọi thiết bị</li>
            <li>Gửi yêu cầu đổi trả trong 7 ngày kể từ khi nhận hàng</li>
          </ul>

          <p className={styles.support}>
            Cần hỗ trợ đặt hàng? Gọi <a href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{phone}</a>
          </p>
        </aside>

        <main className={styles.formPanel}>
          <Link to={ROUTES.HOME} className={styles.backLink}>
            <ArrowLeftOutlined /> Về trang chủ
          </Link>
          <div className={styles.formWrap}>
            <img src="/logo.png" alt={storeName} className={styles.mobileLogo} />
            <Outlet />
          </div>
        </main>
      </div>
    </ConfigProvider>
  );
}
