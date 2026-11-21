import { Link, useLocation } from 'react-router';
import { Button } from 'antd';
import { CloseOutlined } from '@ant-design/icons';
import { resolveProductImageUrl } from '@features/products/api/products.api';
import { ROUTES } from '@routes/routes';
import { useCompareStore, MAX_COMPARE } from '../stores/compare.store';

/** Thanh nổi cuối màn hình khi đã chọn sản phẩm để so sánh */
export function CompareBar() {
  const items = useCompareStore((s) => s.items);
  const remove = useCompareStore((s) => s.remove);
  const clear = useCompareStore((s) => s.clear);
  const { pathname } = useLocation();

  if (items.length === 0 || pathname === ROUTES.COMPARE) return null;

  return (
    <div
      role="region"
      aria-label="Sản phẩm đang so sánh"
      className="fixed bottom-0 inset-x-0 z-[900] bg-white border-t border-gray-200 shadow-[0_-4px_16px_rgba(0,0,0,0.08)]"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex items-center gap-3">
        <div className="flex-1 min-w-0 flex gap-2 overflow-x-auto">
          {items.map((i) => (
            <div key={i.id} className="flex items-center gap-2 border border-gray-200 rounded-lg pl-1 pr-2 py-1 shrink-0 max-w-[220px]">
              <img
                src={i.image_url ? resolveProductImageUrl(i.image_url) : '/placeholder.png'}
                alt=""
                className="w-9 h-9 object-contain"
              />
              <span className="text-xs text-gray-700 line-clamp-2">{i.name}</span>
              <button
                type="button"
                onClick={() => remove(i.id)}
                className="text-gray-400 hover:text-red-600 shrink-0"
                aria-label={`Bỏ ${i.name} khỏi so sánh`}
              >
                <CloseOutlined style={{ fontSize: 11 }} />
              </button>
            </div>
          ))}
          {items.length < MAX_COMPARE && (
            <span className="hidden md:flex items-center text-xs text-gray-400 px-2">
              Chọn thêm tối đa {MAX_COMPARE - items.length} sản phẩm
            </span>
          )}
        </div>
        <Button type="link" onClick={clear} className="hidden sm:inline-flex">Xoá hết</Button>
        <Link to={`${ROUTES.COMPARE}?ids=${items.map((i) => i.id).join(',')}`}>
          <Button type="primary" disabled={items.length < 2} style={{ background: items.length < 2 ? undefined : '#dc2626' }}>
            So sánh ({items.length})
          </Button>
        </Link>
      </div>
    </div>
  );
}
