import { Star } from 'lucide-react';

/** Hiển thị điểm sao (hỗ trợ nửa sao bằng cách tô theo % chiều rộng) */
export function StarRating({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex" aria-label={`${value.toFixed(1)} trên 5 sao`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = Math.max(0, Math.min(1, value - (i - 1)));
        return (
          <span key={i} className="relative inline-block" style={{ width: size, height: size }}>
            <Star size={size} className="absolute inset-0 text-gray-200 fill-current" />
            {fill > 0 && (
              <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
                <Star size={size} className="text-yellow-400 fill-current" />
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}
