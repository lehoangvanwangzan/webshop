import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Breadcrumb, Button, Drawer, Empty, InputNumber, Pagination, Select, Spin, Switch } from 'antd';
import { FilterOutlined, HomeOutlined, CloseOutlined } from '@ant-design/icons';
import { ROUTES } from '@routes/routes';
import { COLORS } from '@shared/constants/colors';
import { useCategories } from '@features/categories/hooks/useCategories';
import { useBrands } from '@features/brands/hooks/useBrands';
import { ProductCard } from '@features/home/components/ProductCard';
import '@features/home/styles/ProductGrid.css';
import { useProducts } from '../hooks/useProducts';
import { formatVnd } from '../utils/price';
import type { ProductSort } from '../types/products.types';
import type { Category } from '@features/categories/types/categories.types';
import type { Brand } from '@features/brands/types/brands.types';
import { Seo } from '@shared/components/Seo';

const PAGE_SIZE = 20;

const SORT_OPTIONS: { value: ProductSort; label: string }[] = [
  { value: 'newest', label: 'Mới nhất' },
  { value: 'featured', label: 'Nổi bật' },
  { value: 'price_asc', label: 'Giá thấp → cao' },
  { value: 'price_desc', label: 'Giá cao → thấp' },
  { value: 'name_asc', label: 'Tên A → Z' },
];

const PRICE_PRESETS: { label: string; min?: number; max?: number }[] = [
  { label: 'Dưới 1 triệu', max: 1_000_000 },
  { label: '1 – 3 triệu', min: 1_000_000, max: 3_000_000 },
  { label: '3 – 5 triệu', min: 3_000_000, max: 5_000_000 },
  { label: '5 – 10 triệu', min: 5_000_000, max: 10_000_000 },
  { label: 'Trên 10 triệu', min: 10_000_000 },
];

const toNumber = (v: string | null) => (v != null && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : undefined);

export function ProductsPage() {
  const [params, setParams] = useSearchParams();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const q = params.get('q') ?? '';
  const categorySlug = params.get('category') ?? '';
  const brandSlug = params.get('brand') ?? '';
  const minPrice = toNumber(params.get('min'));
  const maxPrice = toNumber(params.get('max'));
  const inStock = params.get('in_stock') === '1';
  const sort = (params.get('sort') as ProductSort | null) ?? 'newest';
  const page = toNumber(params.get('page')) ?? 1;

  const { data: categories } = useCategories();
  const { data: brands } = useBrands();
  const { data, isLoading, isFetching, isError, refetch } = useProducts({
    is_active: 1,
    search: q || undefined,
    category: categorySlug || undefined,
    brand: brandSlug || undefined,
    min_price: minPrice,
    max_price: maxPrice,
    in_stock: inStock ? 1 : undefined,
    sort,
    page,
    limit: PAGE_SIZE,
  });

  /** Tìm danh mục (cha hoặc con) theo slug để hiển thị tiêu đề & breadcrumb */
  const activeCategory = findCategory(categories, categorySlug);

  const activeBrands = (brands ?? []).filter((b) => b.is_active);
  const activeBrand = activeBrands.find((b) => b.slug === brandSlug) ?? null;

  /** Cập nhật query string; mọi thay đổi bộ lọc đều quay về trang 1 */
  const update = (changes: Record<string, string | number | undefined | null>, keepPage = false) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([k, v]) => {
      if (v === undefined || v === null || v === '') next.delete(k);
      else next.set(k, String(v));
    });
    if (!keepPage) next.delete('page');
    setParams(next);
    if (keepPage) window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const clearAll = () => setParams(q ? { q } : {});
  const hasFilters = !!(categorySlug || brandSlug || minPrice !== undefined || maxPrice !== undefined || inStock);

  const title = q
    ? `Kết quả tìm kiếm cho "${q}"`
    : activeCategory?.child?.name ?? activeCategory?.parent.name ?? activeBrand?.name ?? 'Tất cả sản phẩm';

  const filters = (
    <FilterPanel
      categories={(categories ?? []).filter((c) => c.is_active)}
      brands={activeBrands}
      categorySlug={categorySlug}
      brandSlug={brandSlug}
      minPrice={minPrice}
      maxPrice={maxPrice}
      inStock={inStock}
      onChange={(changes) => {
        update(changes);
        setDrawerOpen(false);
      }}
    />
  );

  return (
    <div className="py-4">
      <Seo
        title={title}
        description={
          activeCategory
            ? `${activeCategory.child?.name ?? activeCategory.parent.name} chính hãng${activeBrand ? ` ${activeBrand.name}` : ''}: so sánh thông số, giá và tình trạng còn hàng.`
            : undefined
        }
        path={categorySlug ? `${ROUTES.PRODUCTS}?category=${categorySlug}` : ROUTES.PRODUCTS}
        // Trang kết quả tìm kiếm / lọc giá không nên được Google lập chỉ mục
        noindex={!!q || minPrice !== undefined || maxPrice !== undefined || page > 1}
      />
      <Breadcrumb
        style={{ marginBottom: 16, fontSize: 13 }}
        items={[
          { title: <Link to={ROUTES.HOME}><HomeOutlined /> Trang chủ</Link> },
          { title: <Link to={ROUTES.PRODUCTS}>Sản phẩm</Link> },
          ...(activeCategory?.child
            ? [{ title: <a onClick={() => update({ category: activeCategory.parent.slug })}>{activeCategory.parent.name}</a> }]
            : []),
          ...(activeCategory ? [{ title: <span className="text-gray-500">{activeCategory.child?.name ?? activeCategory.parent.name}</span> }] : []),
        ]}
      />

      <div className="flex gap-6">
        {/* Sidebar bộ lọc — desktop */}
        <aside className="hidden lg:block w-64 shrink-0">
          <div className="bg-white rounded-xl border border-gray-100 p-4 sticky top-40">{filters}</div>
        </aside>

        <section className="flex-1 min-w-0">
          <div className="flex items-center gap-3 mb-2">
            <h1 className="text-xl font-bold text-gray-800 m-0">{title}</h1>
            <div className="flex-1 h-0.5 rounded" style={{ background: COLORS.primary }} />
          </div>

          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <span className="text-sm text-gray-500">
              {data ? <>Tìm thấy <b className="text-gray-800">{data.total}</b> sản phẩm</> : ' '}
            </span>
            <div className="flex items-center gap-2">
              <Button className="lg:hidden" icon={<FilterOutlined />} onClick={() => setDrawerOpen(true)}>
                Bộ lọc
              </Button>
              <Select
                value={sort}
                options={SORT_OPTIONS}
                onChange={(v) => update({ sort: v === 'newest' ? undefined : v })}
                style={{ width: 160 }}
              />
            </div>
          </div>

          {/* Các bộ lọc đang áp dụng */}
          {hasFilters && (
            <div className="flex flex-wrap items-center gap-2 mb-4">
              {activeCategory && (
                <FilterChip
                  label={activeCategory.child?.name ?? activeCategory.parent.name}
                  onRemove={() => update({ category: undefined })}
                />
              )}
              {activeBrand && <FilterChip label={activeBrand.name} onRemove={() => update({ brand: undefined })} />}
              {(minPrice !== undefined || maxPrice !== undefined) && (
                <FilterChip
                  label={priceLabel(minPrice, maxPrice)}
                  onRemove={() => update({ min: undefined, max: undefined })}
                />
              )}
              {inStock && <FilterChip label="Còn hàng" onRemove={() => update({ in_stock: undefined })} />}
              <Button type="link" size="small" danger onClick={clearAll}>Xoá tất cả</Button>
            </div>
          )}

          {isLoading ? (
            <div className="py-24 flex justify-center"><Spin size="large" /></div>
          ) : isError ? (
            <div className="py-24 text-center">
              <p className="text-gray-500 mb-4">Không tải được danh sách sản phẩm.</p>
              <Button onClick={() => refetch()}>Thử lại</Button>
            </div>
          ) : !data || data.items.length === 0 ? (
            <div className="py-16">
              <Empty description={q ? `Không tìm thấy sản phẩm nào cho "${q}"` : 'Không có sản phẩm phù hợp'}>
                {hasFilters && <Button onClick={clearAll}>Xoá bộ lọc</Button>}
                {activeCategory?.child && (
                  <Button type="link" onClick={() => update({ category: activeCategory.parent.slug })}>
                    Xem tất cả {activeCategory.parent.name}
                  </Button>
                )}
              </Empty>
            </div>
          ) : (
            <>
              <div
                className={`grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-5 transition-opacity ${isFetching ? 'opacity-60' : ''}`}
              >
                {data.items.map((p) => <ProductCard key={p.id} product={p} />)}
              </div>
              {data.totalPages > 1 && (
                <div className="flex justify-center mt-8">
                  <Pagination
                    current={page}
                    pageSize={PAGE_SIZE}
                    total={data.total}
                    showSizeChanger={false}
                    onChange={(p) => update({ page: p === 1 ? undefined : p }, true)}
                  />
                </div>
              )}
            </>
          )}
        </section>
      </div>

      <Drawer title="Bộ lọc" placement="left" open={drawerOpen} onClose={() => setDrawerOpen(false)} width={300}>
        {filters}
      </Drawer>
    </div>
  );
}

function findCategory(categories: Category[] | undefined, slug: string) {
  if (!slug || !categories) return null;
  for (const c of categories) {
    if (c.slug === slug) return { parent: c, child: null };
    const child = c.children?.find((ch) => ch.slug === slug);
    if (child) return { parent: c, child };
  }
  return null;
}

function priceLabel(min?: number, max?: number) {
  if (min !== undefined && max !== undefined) return `${formatVnd(min)} – ${formatVnd(max)}`;
  if (min !== undefined) return `Từ ${formatVnd(min)}`;
  return `Đến ${formatVnd(max ?? 0)}`;
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs bg-red-50 text-red-700 border border-red-100 rounded-full pl-3 pr-2 py-1">
      {label}
      <button type="button" onClick={onRemove} className="hover:text-red-900" aria-label={`Bỏ lọc ${label}`}>
        <CloseOutlined style={{ fontSize: 10 }} />
      </button>
    </span>
  );
}

/* ─── Bộ lọc (dùng chung cho sidebar & drawer) ─── */

interface FilterPanelProps {
  categories: Category[];
  brands: Brand[];
  categorySlug: string;
  brandSlug: string;
  minPrice?: number;
  maxPrice?: number;
  inStock: boolean;
  onChange: (changes: Record<string, string | number | undefined>) => void;
}

function FilterPanel({ categories, brands, categorySlug, brandSlug, minPrice, maxPrice, inStock, onChange }: FilterPanelProps) {
  const [customMin, setCustomMin] = useState<number | null>(minPrice ?? null);
  const [customMax, setCustomMax] = useState<number | null>(maxPrice ?? null);
  const [showAllBrands, setShowAllBrands] = useState(false);

  const openParentId = categories.find(
    (c) => c.slug === categorySlug || c.children?.some((ch) => ch.slug === categorySlug),
  )?.id;
  const visibleBrands = showAllBrands ? brands : brands.slice(0, 8);

  const itemClass = (active: boolean) =>
    `block w-full text-left text-sm py-1 px-2 rounded cursor-pointer transition-colors ${
      active ? 'bg-red-50 text-red-600 font-semibold' : 'text-gray-700 hover:text-red-600'
    }`;

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-bold text-gray-800 uppercase mb-2">Danh mục</h3>
        <button type="button" className={itemClass(!categorySlug)} onClick={() => onChange({ category: undefined })}>
          Tất cả danh mục
        </button>
        {categories.map((c) => (
          <div key={c.id}>
            <button type="button" className={itemClass(c.slug === categorySlug)} onClick={() => onChange({ category: c.slug })}>
              {c.name}
            </button>
            {openParentId === c.id && (c.children?.length ?? 0) > 0 && (
              <div className="ml-3 border-l border-gray-100 pl-2">
                {c.children!.filter((ch) => ch.is_active).map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    className={itemClass(ch.slug === categorySlug)}
                    onClick={() => onChange({ category: ch.slug })}
                  >
                    {ch.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {brands.length > 0 && (
        <div>
          <h3 className="text-sm font-bold text-gray-800 uppercase mb-2">Thương hiệu</h3>
          <div className="flex flex-wrap gap-2">
            {visibleBrands.map((b) => {
              const active = b.slug === brandSlug;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onChange({ brand: active ? undefined : b.slug })}
                  className={`text-xs px-3 py-1 rounded-full border transition-colors ${
                    active ? 'border-red-500 bg-red-50 text-red-600 font-semibold' : 'border-gray-200 text-gray-700 hover:border-red-300'
                  }`}
                >
                  {b.name}
                </button>
              );
            })}
          </div>
          {brands.length > 8 && (
            <Button type="link" size="small" className="px-0 mt-1" onClick={() => setShowAllBrands((v) => !v)}>
              {showAllBrands ? 'Thu gọn' : `Xem thêm ${brands.length - 8} thương hiệu`}
            </Button>
          )}
        </div>
      )}

      <div>
        <h3 className="text-sm font-bold text-gray-800 uppercase mb-2">Khoảng giá</h3>
        {PRICE_PRESETS.map((p) => {
          const active = p.min === minPrice && p.max === maxPrice;
          return (
            <button
              key={p.label}
              type="button"
              className={itemClass(active)}
              onClick={() => (active ? onChange({ min: undefined, max: undefined }) : onChange({ min: p.min, max: p.max }))}
            >
              {p.label}
            </button>
          );
        })}
        <div className="flex items-center gap-2 mt-3">
          <InputNumber<number>
            size="small"
            min={0}
            placeholder="Từ"
            value={customMin}
            onChange={setCustomMin}
            formatter={(v) => (v ? Number(v).toLocaleString('vi-VN') : '')}
            parser={(v) => Number((v ?? '').replace(/\D/g, ''))}
            style={{ width: '100%' }}
          />
          <span className="text-gray-400">–</span>
          <InputNumber<number>
            size="small"
            min={0}
            placeholder="Đến"
            value={customMax}
            onChange={setCustomMax}
            formatter={(v) => (v ? Number(v).toLocaleString('vi-VN') : '')}
            parser={(v) => Number((v ?? '').replace(/\D/g, ''))}
            style={{ width: '100%' }}
          />
        </div>
        <Button
          size="small"
          block
          className="mt-2"
          onClick={() => onChange({ min: customMin ?? undefined, max: customMax ?? undefined })}
        >
          Áp dụng
        </Button>
      </div>

      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-gray-700">Chỉ hiện hàng còn</span>
        <Switch size="small" checked={inStock} onChange={(v) => onChange({ in_stock: v ? 1 : undefined })} />
      </div>
    </div>
  );
}
