import { usePublicSettings } from '@features/settings/hooks/useSettings';

interface SeoProps {
  /** Tiêu đề trang (không gồm tên cửa hàng — tự nối thêm) */
  title?: string;
  description?: string | null;
  /** Đường dẫn chuẩn của trang, VD "/products/abc" */
  path?: string;
  image?: string | null;
  type?: 'website' | 'product';
  /** Dữ liệu có cấu trúc schema.org cho Google */
  jsonLd?: Record<string, unknown>;
  noindex?: boolean;
}

const clip = (s: string, n = 160) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/**
 * Thẻ title / meta / Open Graph cho từng trang.
 * React 19 tự đưa <title>, <meta>, <link> lên <head>.
 */
export function Seo({ title, description, path, image, type = 'website', jsonLd, noindex }: SeoProps) {
  const { data: store } = usePublicSettings();
  const storeName = store?.store_name || 'Hoàng Văn';
  const fullTitle = title ? `${title} | ${storeName}` : `${storeName} — ${store?.store_description ?? 'Thiết bị mạng chính hãng'}`;
  const desc = clip((description || store?.store_description || '').replace(/\s+/g, ' ').trim());
  const url = path ? new URL(path, window.location.origin).href : undefined;
  const img = image ? new URL(image, window.location.origin).href : undefined;

  return (
    <>
      <title>{fullTitle}</title>
      {desc && <meta name="description" content={desc} />}
      {noindex && <meta name="robots" content="noindex" />}
      {url && <link rel="canonical" href={url} />}
      <meta property="og:site_name" content={storeName} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:type" content={type} />
      {desc && <meta property="og:description" content={desc} />}
      {url && <meta property="og:url" content={url} />}
      {img && <meta property="og:image" content={img} />}
      {jsonLd && (
        <script
          type="application/ld+json"
          // JSON.stringify không escape "</" → thay để không đóng thẻ script sớm
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
        />
      )}
    </>
  );
}
