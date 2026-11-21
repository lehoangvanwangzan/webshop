import styles from './MainFooter.module.css';
import { Link } from 'react-router';
import { usePublicSettings } from '@features/settings/hooks/useSettings';
import { ROUTES } from '@routes/routes';

const POLICY_LINKS = [
  'Chính sách bảo hành',
  'Chính sách đổi trả',
  'Chính sách vận chuyển',
  'Điều khoản sử dụng',
];

/** Responsive: desktop 3 cột → tablet 1 + 2 cột → mobile 1 cột (xem MainFooter.module.css) */
export function MainFooter() {
  // Thông tin cửa hàng lấy từ trang Cài đặt (mặc định giống giá trị cũ khi chưa tải xong)
  const { data: s } = usePublicSettings();
  const storeName = s?.store_name || 'Hoàng Văn';
  const phone = s?.store_phone ?? '0934.666.003';
  const email = s?.store_email ?? 'sales@hoangvan.vn';
  const address = s?.store_address ?? 'Hà Nội & Hồ Chí Minh';
  const description = s?.store_description ?? 'Giải pháp công nghệ toàn diện cho doanh nghiệp và cá nhân.';

  return (
    <footer className={styles.footer}>
      <div className={styles.grid}>
        {/* Branding */}
        <div className={styles.brand}>
          <img src="/logo.png" alt={storeName} className={styles.logo} />
          <p className={styles.text}>
            {storeName} — {description}
          </p>
        </div>

        {/* Contact */}
        <div>
          <h4 className={styles.heading}>Liên hệ</h4>
          <ul className={styles.list}>
            {phone && (
              <li className={styles.contactItem}><span>📞</span><a href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{phone}</a></li>
            )}
            {email && (
              <li className={styles.contactItem}><span>✉️</span><a href={`mailto:${email}`}>{email}</a></li>
            )}
            {address && <li className={styles.contactItem}><span>📍</span><span>{address}</span></li>}
            {s?.store_website && (
              <li className={styles.contactItem}><span>🌐</span><a href={s.store_website} target="_blank" rel="noreferrer">{s.store_website.replace(/^https?:\/\//, '')}</a></li>
            )}
          </ul>
        </div>

        {/* Policies */}
        <div>
          <h4 className={styles.heading}>Chính sách</h4>
          <ul className={styles.list}>
            <li><Link to={ROUTES.WARRANTY}>Tra cứu bảo hành</Link></li>
            {POLICY_LINKS.map((t) => (
              <li key={t}><a href="#">{t}</a></li>
            ))}
          </ul>
        </div>
      </div>

      <div className={styles.copyright}>
        © {new Date().getFullYear()} {storeName}. All rights reserved.
      </div>
    </footer>
  );
}
