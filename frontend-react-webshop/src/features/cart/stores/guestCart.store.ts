import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AddCartItemPayload } from '../types/cart.types';

const MAX_QTY = 999;

interface GuestCartStore {
  /** Giỏ hàng khi chưa đăng nhập — chỉ lưu id + số lượng, giá / tồn kho lấy từ server */
  items: AddCartItemPayload[];
  add: (item: AddCartItemPayload) => void;
  setQuantity: (productId: number, quantity: number) => void;
  remove: (productId: number) => void;
  clear: () => void;
}

export const useGuestCartStore = create<GuestCartStore>()(
  persist(
    (set) => ({
      items: [],
      add: ({ product_id, quantity }) =>
        set((s) => {
          const existing = s.items.find((i) => i.product_id === product_id);
          return {
            items: existing
              ? s.items.map((i) =>
                  i.product_id === product_id ? { ...i, quantity: Math.min(i.quantity + quantity, MAX_QTY) } : i,
                )
              : [{ product_id, quantity: Math.min(quantity, MAX_QTY) }, ...s.items],
          };
        }),
      setQuantity: (productId, quantity) =>
        set((s) => ({
          items: s.items.map((i) => (i.product_id === productId ? { ...i, quantity: Math.min(quantity, MAX_QTY) } : i)),
        })),
      remove: (productId) => set((s) => ({ items: s.items.filter((i) => i.product_id !== productId) })),
      clear: () => set({ items: [] }),
    }),
    { name: 'guest-cart' },
  ),
);
