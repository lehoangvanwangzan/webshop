/** Link trang chi tiết: ưu tiên slug (thân thiện SEO), không có slug thì dùng id (trang tự chuyển sang slug) */
export const productPath = (p: { id: number; slug?: string | null }) =>
  p.slug ? `/products/${encodeURIComponent(p.slug)}` : `/products/${p.id}`;
