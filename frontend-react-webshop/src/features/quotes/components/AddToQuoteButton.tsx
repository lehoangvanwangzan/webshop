import { App } from 'antd';
import { FileTextOutlined } from '@ant-design/icons';
import { Link } from 'react-router';
import type { Product } from '@features/products/types/products.types';
import { ROUTES } from '@routes/routes';
import { useQuoteListStore, MAX_QUOTE_ITEMS } from '../stores/quote.store';

/** Thêm sản phẩm vào danh sách yêu cầu báo giá (dùng ở trang chi tiết sản phẩm) */
export function AddToQuoteButton({ product, quantity = 1 }: { product: Product; quantity?: number }) {
  const { message } = App.useApp();
  const add = useQuoteListStore((s) => s.add);
  const inList = useQuoteListStore((s) => s.items.some((i) => i.id === product.id));

  const onClick = () => {
    const ok = add({
      id: product.id,
      slug: product.slug,
      name: product.name,
      sku: product.sku,
      image_url: product.images?.[0]?.image_url ?? null,
      quantity,
    });
    if (!ok) {
      message.warning(`Mỗi yêu cầu báo giá tối đa ${MAX_QUOTE_ITEMS} sản phẩm`);
      return;
    }
    message.success({
      content: (
        <span>
          Đã thêm vào danh sách báo giá. <Link to={ROUTES.QUOTE_REQUEST} className="font-semibold">Gửi yêu cầu →</Link>
        </span>
      ),
    });
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-blue-700 transition-colors"
    >
      <FileTextOutlined /> {inList ? 'Thêm nữa vào báo giá' : 'Yêu cầu báo giá'}
    </button>
  );
}
