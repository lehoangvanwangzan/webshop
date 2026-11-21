import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { App } from 'antd';
import { cartApi } from '../api/cart.api';
import type { Cart, AddCartItemPayload } from '../types/cart.types';
import { useAuthStore } from '@features/auth/stores/auth.store';
import { useGuestCartStore } from '../stores/guestCart.store';
import { ROUTES } from '@routes/routes';

/** Key theo user để đăng xuất / đổi tài khoản không thấy giỏ của người trước */
const useCartKey = () => {
  const userId = useAuthStore((s) => s.user?.id);
  return ['cart', userId] as const;
};

export const getApiErrorMessage = (err: unknown, fallback = 'Có lỗi xảy ra') => {
  const msg = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  const first = Array.isArray(msg) ? msg[0] : msg;
  // Lỗi của trường lồng nhau có tiền tố tên trường (VD: "invoice.Mã số thuế...") → bỏ đi
  return first ? first.replace(/^[a-z_]+(\.\d+)?\./, '') : fallback;
};

/**
 * Giỏ hàng hiện tại.
 * - Đã đăng nhập: giỏ trên server
 * - Chưa đăng nhập: giỏ lưu ở trình duyệt, server chỉ tính giá / tồn kho (cùng định dạng Cart,
 *   id mỗi dòng = product_id)
 */
export function useCart() {
  const token = useAuthStore((s) => s.token);
  const key = useCartKey();
  const guestItems = useGuestCartStore((s) => s.items);

  const serverCart = useQuery({
    queryKey: key,
    queryFn: () => cartApi.get(),
    enabled: !!token,
  });
  const guestCart = useQuery({
    queryKey: ['guest-cart', guestItems],
    queryFn: () => cartApi.previewGuest(guestItems),
    enabled: !token,
    placeholderData: keepPreviousData,
  });
  return token ? serverCart : guestCart;
}

/** Các mutation đều nhận lại toàn bộ giỏ → ghi thẳng vào cache, không cần refetch */
function useCartMutation<TVars>(
  mutationFn: (vars: TVars) => Promise<Cart>,
  guestFn: (vars: TVars) => void,
) {
  const qc = useQueryClient();
  const key = useCartKey();
  const token = useAuthStore((s) => s.token);
  const { message } = App.useApp();
  return useMutation({
    // Giỏ khách: cập nhật store, useCart tự tính lại theo danh sách mới
    mutationFn: async (vars: TVars) => {
      if (token) return mutationFn(vars);
      guestFn(vars);
      return null;
    },
    onSuccess: (cart) => {
      if (cart) qc.setQueryData(key, cart);
    },
    onError: (err) => message.error(getApiErrorMessage(err)),
  });
}

export function useUpdateCartItem() {
  const setQuantity = useGuestCartStore((s) => s.setQuantity);
  return useCartMutation(
    ({ itemId, quantity }: { itemId: number; quantity: number }) => cartApi.updateItem(itemId, quantity),
    ({ itemId, quantity }) => setQuantity(itemId, quantity),
  );
}

export function useRemoveCartItem() {
  const remove = useGuestCartStore((s) => s.remove);
  return useCartMutation((itemId: number) => cartApi.removeItem(itemId), remove);
}

export function useClearCart() {
  const clear = useGuestCartStore((s) => s.clear);
  return useCartMutation<void>(() => cartApi.clear(), clear);
}

/** Thêm vào giỏ — chưa đăng nhập thì lưu vào giỏ trình duyệt, đăng nhập sẽ tự gộp */
export function useAddToCart() {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const addGuest = useGuestCartStore((s) => s.add);
  const mutation = useCartMutation((payload: AddCartItemPayload) => cartApi.addItem(payload), addGuest);

  const addToCart = async (payload: AddCartItemPayload, options?: { goToCart?: boolean }) => {
    try {
      await mutation.mutateAsync(payload);
    } catch {
      return; // lỗi đã được báo trong onError
    }
    if (options?.goToCart) {
      navigate(ROUTES.CART);
    } else {
      message.success(`Đã thêm ${payload.quantity} sản phẩm vào giỏ hàng`);
    }
  };

  return { addToCart, isPending: mutation.isPending };
}

/**
 * Gọi ngay sau khi đăng nhập: gộp giỏ trình duyệt vào giỏ tài khoản rồi xoá giỏ trình duyệt.
 * Lỗi không chặn đăng nhập — giỏ trình duyệt được giữ lại để thử lần sau.
 */
export async function mergeGuestCartAfterLogin() {
  const { items, clear } = useGuestCartStore.getState();
  if (items.length === 0) return;
  try {
    await cartApi.merge(items);
    clear();
  } catch {
    /* giữ giỏ trình duyệt */
  }
}
