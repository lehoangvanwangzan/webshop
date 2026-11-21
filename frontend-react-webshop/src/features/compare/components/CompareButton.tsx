import { App, Tooltip } from 'antd';
import { SwapOutlined } from '@ant-design/icons';
import type { Product } from '@features/products/types/products.types';
import { useCompareStore, MAX_COMPARE } from '../stores/compare.store';

/**
 * Nút thêm / bỏ sản phẩm khỏi danh sách so sánh.
 * variant "icon": nút tròn trên thẻ sản phẩm; "text": nút có chữ ở trang chi tiết.
 */
export function CompareButton({
  product,
  variant = 'icon',
  className = '',
}: {
  product: Product;
  variant?: 'icon' | 'text';
  className?: string;
}) {
  const { message } = App.useApp();
  const selected = useCompareStore((s) => s.items.some((i) => i.id === product.id));
  const toggle = useCompareStore((s) => s.toggle);

  const onClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const result = toggle({
      id: product.id,
      slug: product.slug,
      name: product.name,
      image_url: product.images?.[0]?.image_url ?? null,
      category_id: product.category_id,
    });
    if (result === 'full') message.warning(`So sánh tối đa ${MAX_COMPARE} sản phẩm. Bỏ bớt một sản phẩm trong thanh so sánh trước.`);
  };

  const label = selected ? 'Bỏ khỏi so sánh' : 'Thêm vào so sánh';

  if (variant === 'text') {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={selected}
        className={`inline-flex items-center gap-2 text-sm font-semibold transition-colors ${
          selected ? 'text-blue-700' : 'text-gray-600 hover:text-blue-700'
        } ${className}`}
      >
        <SwapOutlined /> {selected ? 'Đang so sánh' : 'So sánh'}
      </button>
    );
  }

  return (
    <Tooltip title={label}>
      <button
        type="button"
        onClick={onClick}
        aria-pressed={selected}
        aria-label={label}
        className={`flex items-center justify-center rounded-full shadow-md transition-colors ${
          selected ? 'bg-blue-600 text-white' : 'bg-white/90 text-gray-500 hover:text-blue-600'
        } ${className}`}
      >
        <SwapOutlined />
      </button>
    </Tooltip>
  );
}
