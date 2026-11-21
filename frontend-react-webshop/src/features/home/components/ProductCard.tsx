import { ShoppingCartOutlined } from '@ant-design/icons';
import { Link } from 'react-router';
import type { Product } from '@/features/products/types/products.types';
import { resolveProductImageUrl } from '@/features/products/api/products.api';
import { productPath } from '@/features/products/utils/productPath';
import { useAddToCart } from '@/features/cart/hooks/useCart';
import { formatVnd, getPriceInfo } from '@/features/products/utils/price';
import { StarRating } from '@/features/reviews/components/StarRating';
import { WishlistButton } from '@/features/wishlist/components/WishlistButton';
import { CompareButton } from '@/features/compare/components/CompareButton';

export function ProductCard({ product }: { product: Product }) {
  const imgUrl = product.images?.[0]?.image_url
    ? resolveProductImageUrl(product.images[0].image_url)
    : '/placeholder.png';

  const productDetailUrl = productPath(product);
  const { addToCart, isPending } = useAddToCart();
  const { finalPrice, originalPrice } = getPriceInfo(product);

  return (
    <div className="product-card group">
      {product.is_featured && (
        <div className="product-card__badge">BÁN CHẠY</div>
      )}

      <WishlistButton productId={product.id} size={16} className="absolute top-2 right-2 z-10 w-8 h-8" />
      <CompareButton product={product} className="absolute top-12 right-2 z-10 w-8 h-8" />

      <Link to={productDetailUrl} className="block overflow-hidden">
        <img 
          src={imgUrl} 
          alt={product.name} 
          className="product-card__image transition-transform duration-500 group-hover:scale-110" 
        />
      </Link>

      <div className="product-card__content">
        <Link to={productDetailUrl}>
          <div className="product-card__name hover:text-indigo-600 transition-colors">{product.name}</div>
        </Link>
        {product.rating_summary && product.rating_summary.total_reviews > 0 && (
          <div className="flex items-center gap-1 mb-2 text-[11px] text-gray-500">
            <StarRating value={product.rating_summary.average_rating} size={11} />
            <span>({product.rating_summary.total_reviews})</span>
          </div>
        )}

        <div className="product-card__footer">
          <div>
            <div className="product-card__price">{formatVnd(finalPrice)}</div>
            {originalPrice && <div className="product-card__price-old">{formatVnd(originalPrice)}</div>}
          </div>
          <button
            className="product-card__cart-btn"
            title="Thêm vào giỏ hàng"
            disabled={isPending}
            onClick={() => addToCart({ product_id: product.id, quantity: 1 })}
          >
            <ShoppingCartOutlined />
          </button>
        </div>
      </div>
    </div>
  );
}
