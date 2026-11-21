import { Heart } from 'lucide-react';
import { useWishlistIds, useToggleWishlist } from '../hooks/useWishlist';

/** Nút trái tim — dùng trên thẻ sản phẩm & trang chi tiết */
export function WishlistButton({
  productId,
  size = 18,
  className = '',
}: {
  productId: number;
  size?: number;
  className?: string;
}) {
  const { data: ids } = useWishlistIds();
  const { toggle, isPending } = useToggleWishlist();
  const liked = ids?.has(productId) ?? false;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle(productId, liked);
      }}
      disabled={isPending}
      title={liked ? 'Bỏ yêu thích' : 'Thêm vào yêu thích'}
      aria-pressed={liked}
      className={`flex items-center justify-center rounded-full bg-white/90 shadow-md hover:scale-110 transition-transform disabled:opacity-70 ${className}`}
    >
      <Heart size={size} className={liked ? 'fill-red-500 text-red-500' : 'text-gray-400'} />
    </button>
  );
}
