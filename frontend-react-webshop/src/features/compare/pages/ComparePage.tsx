import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQueries } from '@tanstack/react-query';
import { Breadcrumb, Button, Empty, Spin, Switch } from 'antd';
import { HomeOutlined, CloseOutlined, ShoppingCartOutlined } from '@ant-design/icons';
import { ROUTES } from '@routes/routes';
import { COLORS } from '@shared/constants/colors';
import { Seo } from '@shared/components/Seo';
import { productsApi, resolveProductImageUrl } from '@features/products/api/products.api';
import { productPath } from '@features/products/utils/productPath';
import { formatVnd, getPriceInfo } from '@features/products/utils/price';
import { useAddToCart } from '@features/cart/hooks/useCart';
import type { Product } from '@features/products/types/products.types';
import { useCompareStore, MAX_COMPARE } from '../stores/compare.store';

interface Row {
  label: string;
  values: string[];
}

/** So khớp tên thông số không phân biệt hoa thường / khoảng trắng */
const specKey = (name: string) => name.toLowerCase().replace(/\s+/g, ' ').trim();

function buildRows(products: Product[]): Row[] {
  const base: Row[] = [
    { label: 'Hãng', values: products.map((p) => p.brand?.name ?? '—') },
    { label: 'Danh mục', values: products.map((p) => p.child_category?.name ?? p.category?.name ?? '—') },
    { label: 'Bảo hành', values: products.map((p) => (p.warranty_months ? `${p.warranty_months} tháng` : '—')) },
    { label: 'Tình trạng', values: products.map((p) => (p.stock > 0 ? 'Còn hàng' : 'Hết hàng')) },
  ];

  // Gộp tên thông số của tất cả sản phẩm, giữ thứ tự xuất hiện đầu tiên
  const order: { key: string; label: string }[] = [];
  for (const p of products) {
    for (const s of p.specs ?? []) {
      const key = specKey(s.name);
      if (!order.some((o) => o.key === key)) order.push({ key, label: s.name });
    }
  }
  const specRows = order.map(({ key, label }) => ({
    label,
    values: products.map((p) => p.specs?.find((s) => specKey(s.name) === key)?.value ?? '—'),
  }));
  return [...base, ...specRows];
}

const isDifferent = (row: Row) => new Set(row.values.map((v) => v.toLowerCase().trim())).size > 1;

export function ComparePage() {
  const [params, setParams] = useSearchParams();
  const storeItems = useCompareStore((s) => s.items);
  const removeFromStore = useCompareStore((s) => s.remove);
  const [onlyDiff, setOnlyDiff] = useState(false);
  const { addToCart, isPending } = useAddToCart();

  // Ưu tiên danh sách trên link (chia sẻ được), không có thì lấy danh sách đang chọn
  const idsFromUrl = (params.get('ids') ?? '')
    .split(',')
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);
  const ids = (idsFromUrl.length ? idsFromUrl : storeItems.map((i) => i.id)).slice(0, MAX_COMPARE);

  const removeOne = (id: number) => {
    removeFromStore(id);
    if (idsFromUrl.length) setParams({ ids: ids.filter((x) => x !== id).join(',') }, { replace: true });
  };

  const results = useQueries({
    queries: ids.map((id) => ({ queryKey: ['product', String(id)], queryFn: () => productsApi.findOne(id) })),
  });
  const loading = results.some((r) => r.isLoading);
  const products = results.map((r) => r.data).filter((p): p is Product => !!p);
  const rows = buildRows(products);
  const shownRows = onlyDiff ? rows.filter(isDifferent) : rows;
  const noSpecs = products.length > 0 && products.every((p) => !p.specs?.length);

  return (
    <div className="py-4">
      <Seo title="So sánh sản phẩm" noindex />
      <Breadcrumb
        style={{ marginBottom: 16, fontSize: 13 }}
        items={[
          { title: <Link to={ROUTES.HOME}><HomeOutlined /> Trang chủ</Link> },
          { title: <span className="text-gray-500">So sánh sản phẩm</span> },
        ]}
      />
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h1 className="text-xl font-bold text-gray-800 m-0">So sánh sản phẩm</h1>
        {products.length > 1 && (
          <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
            <Switch size="small" checked={onlyDiff} onChange={setOnlyDiff} />
            Chỉ hiện điểm khác nhau
          </label>
        )}
      </div>

      {loading ? (
        <div className="py-24 flex justify-center"><Spin size="large" /></div>
      ) : products.length < 2 ? (
        <div className="py-16">
          <Empty description="Chọn ít nhất 2 sản phẩm để so sánh. Bấm biểu tượng so sánh trên thẻ sản phẩm hoặc trang chi tiết.">
            <Link to={ROUTES.PRODUCTS}>
              <Button type="primary" style={{ background: COLORS.primary }}>Xem sản phẩm</Button>
            </Link>
          </Empty>
        </div>
      ) : (
        <>
          {noSpecs && (
            <p className="text-sm text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 mb-4">
              Các sản phẩm này chưa có bảng thông số kỹ thuật, nên chỉ so sánh được thông tin cơ bản.
            </p>
          )}
          <div className="overflow-x-auto border border-gray-200 rounded-xl bg-white">
            <table className="w-full border-collapse text-sm" style={{ minWidth: 220 + products.length * 220 }}>
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-gray-50 w-[200px] p-3 text-left align-bottom text-gray-500 font-medium border-b border-gray-200">
                    {products.length} sản phẩm
                  </th>
                  {products.map((p) => {
                    const price = getPriceInfo(p);
                    return (
                      <th key={p.id} className="p-3 align-top text-left font-normal border-b border-l border-gray-200 w-[220px]">
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => removeOne(p.id)}
                            className="absolute -top-1 right-0 text-gray-400 hover:text-red-600"
                            aria-label={`Bỏ ${p.name} khỏi so sánh`}
                          >
                            <CloseOutlined />
                          </button>
                          <Link to={productPath(p)} className="block">
                            <img
                              src={p.images?.[0] ? resolveProductImageUrl(p.images[0].image_url) : '/placeholder.png'}
                              alt={p.name}
                              className="w-28 h-28 object-contain mx-auto mb-2"
                            />
                            <span className="block font-semibold text-gray-800 hover:text-red-600 line-clamp-3">{p.name}</span>
                          </Link>
                          <div className="mt-2 font-bold" style={{ color: COLORS.primary }}>{formatVnd(price.finalPrice)}</div>
                          {price.originalPrice && (
                            <div className="text-xs text-gray-400 line-through">{formatVnd(price.originalPrice)}</div>
                          )}
                          <Button
                            size="small"
                            className="mt-2"
                            icon={<ShoppingCartOutlined />}
                            disabled={p.stock <= 0 || isPending}
                            onClick={() => addToCart({ product_id: p.id, quantity: 1 })}
                          >
                            Thêm vào giỏ
                          </Button>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {shownRows.map((row) => {
                  const diff = isDifferent(row);
                  return (
                    <tr key={row.label} className={diff ? 'bg-amber-50/60' : ''}>
                      <th scope="row" className="sticky left-0 z-10 bg-gray-50 p-3 text-left font-medium text-gray-700 border-b border-gray-100 align-top">
                        {row.label}
                      </th>
                      {row.values.map((v, i) => (
                        <td key={i} className="p-3 border-b border-l border-gray-100 align-top text-gray-700 whitespace-pre-line">
                          {v}
                        </td>
                      ))}
                    </tr>
                  );
                })}
                {shownRows.length === 0 && (
                  <tr>
                    <td colSpan={products.length + 1} className="p-6 text-center text-gray-500">
                      Các sản phẩm giống nhau ở mọi thông số đang có.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-gray-400 mt-2">Dòng tô vàng là thông số khác nhau giữa các sản phẩm.</p>
        </>
      )}
    </div>
  );
}
