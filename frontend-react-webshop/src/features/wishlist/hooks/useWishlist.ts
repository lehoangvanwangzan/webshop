import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useLocation } from 'react-router';
import { App } from 'antd';
import { useAuthStore } from '@features/auth/stores/auth.store';
import { getApiErrorMessage } from '@features/cart/hooks/useCart';
import { ROUTES } from '@routes/routes';
import { wishlistApi } from '../api/wishlist.api';

/** Key theo user để đổi tài khoản không thấy danh sách của người trước */
const useKeys = () => {
  const userId = useAuthStore((s) => s.user?.id);
  return { ids: ['wishlist-ids', userId] as const, items: ['wishlist', userId] as const };
};

export function useWishlistIds() {
  const token = useAuthStore((s) => s.token);
  const { ids } = useKeys();
  return useQuery({
    queryKey: ids,
    queryFn: wishlistApi.getIds,
    enabled: !!token,
    staleTime: 60_000,
    select: (list) => new Set(list),
  });
}

export function useWishlist() {
  const { items } = useKeys();
  return useQuery({ queryKey: items, queryFn: wishlistApi.getItems });
}

/**
 * Bật / tắt yêu thích — chưa đăng nhập thì chuyển sang trang đăng nhập.
 * Cập nhật lạc quan để trái tim đổi màu ngay khi bấm.
 */
export function useToggleWishlist() {
  const token = useAuthStore((s) => s.token);
  const qc = useQueryClient();
  const keys = useKeys();
  const navigate = useNavigate();
  const location = useLocation();
  const { message } = App.useApp();

  const mutation = useMutation({
    mutationFn: ({ productId, liked }: { productId: number; liked: boolean }) =>
      liked ? wishlistApi.remove(productId) : wishlistApi.add(productId),
    onMutate: async ({ productId, liked }) => {
      await qc.cancelQueries({ queryKey: keys.ids });
      const previous = qc.getQueryData<number[]>(keys.ids);
      qc.setQueryData<number[]>(keys.ids, (cur = []) =>
        liked ? cur.filter((id) => id !== productId) : [...cur, productId],
      );
      return { previous };
    },
    onError: (err, _vars, ctx) => {
      qc.setQueryData(keys.ids, ctx?.previous);
      message.error(getApiErrorMessage(err));
    },
    onSuccess: (ids, { liked }) => {
      qc.setQueryData(keys.ids, ids);
      qc.invalidateQueries({ queryKey: keys.items });
      message.success(liked ? 'Đã bỏ khỏi danh sách yêu thích' : 'Đã thêm vào danh sách yêu thích');
    },
  });

  const toggle = (productId: number, liked: boolean) => {
    if (!token) {
      message.info('Vui lòng đăng nhập để lưu sản phẩm yêu thích');
      navigate(ROUTES.LOGIN, { state: { from: location.pathname } });
      return;
    }
    mutation.mutate({ productId, liked });
  };

  return { toggle, isPending: mutation.isPending };
}
