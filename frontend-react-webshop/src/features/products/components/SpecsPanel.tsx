import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { Product } from '../types/products.types';

const COLLAPSED_ROWS = 8;

/** Bảng thông số ở trang chi tiết: thông tin cơ bản + thông số kỹ thuật, bảng dài thì thu gọn */
export function SpecsPanel({ product }: { product: Product }) {
  const [expanded, setExpanded] = useState(false);
  const rows = [
    { name: 'Mã sản phẩm', value: product.sku },
    { name: 'Thương hiệu', value: product.brand?.name ?? '—' },
    { name: 'Bảo hành', value: product.warranty_months ? `${product.warranty_months} tháng` : '—' },
    { name: 'Tình trạng', value: product.stock > 0 ? 'Còn hàng' : 'Hết hàng' },
    ...(product.specs ?? []),
  ];
  const visible = expanded ? rows : rows.slice(0, COLLAPSED_ROWS);

  return (
    <div className="bg-white rounded-2xl overflow-hidden shadow-sm sticky top-40 border border-gray-100">
      <h2 className="text-base font-bold text-gray-900 p-5 m-0 border-b border-gray-100 bg-gray-50/50">Thông số kỹ thuật</h2>
      <dl className="divide-y divide-gray-50 m-0">
        {visible.map((r, i) => (
          <div key={`${r.name}-${i}`} className="flex justify-between px-4 py-3 gap-4">
            <dt className="text-xs font-semibold text-gray-500 w-1/2">{r.name}</dt>
            <dd className="text-xs text-gray-800 text-right w-1/2 m-0 whitespace-pre-line break-words">{r.value}</dd>
          </div>
        ))}
      </dl>
      {!product.specs?.length && (
        <p className="px-4 py-3 text-xs text-gray-400 m-0">Thông số chi tiết đang được cập nhật. Gọi hotline để được tư vấn.</p>
      )}
      {rows.length > COLLAPSED_ROWS && (
        <div className="p-4">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="w-full py-2.5 px-4 border border-gray-200 rounded-xl text-xs font-bold text-gray-700 hover:bg-gray-50 flex items-center justify-center gap-1"
          >
            {expanded ? 'Thu gọn' : `Xem tất cả ${rows.length} thông số`}
            <ChevronDown size={14} className={expanded ? 'rotate-180' : ''} />
          </button>
        </div>
      )}
    </div>
  );
}
