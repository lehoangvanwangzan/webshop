import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const MAX_QUOTE_ITEMS = 50;

export interface QuoteListItem {
  id: number;
  slug: string;
  name: string;
  sku: string;
  image_url: string | null;
  quantity: number;
  note?: string;
}

interface QuoteListStore {
  items: QuoteListItem[];
  /** Thêm mới hoặc cộng dồn số lượng; false khi danh sách đã đầy */
  add: (item: QuoteListItem) => boolean;
  update: (id: number, patch: Partial<Pick<QuoteListItem, 'quantity' | 'note'>>) => void;
  remove: (id: number) => void;
  clear: () => void;
}

/** Danh sách sản phẩm khách muốn xin báo giá — lưu trong trình duyệt, không cần đăng nhập */
export const useQuoteListStore = create<QuoteListStore>()(
  persist(
    (set, get) => ({
      items: [],
      add: (item) => {
        const { items } = get();
        const existing = items.find((i) => i.id === item.id);
        if (existing) {
          set({ items: items.map((i) => (i.id === item.id ? { ...i, quantity: i.quantity + item.quantity } : i)) });
          return true;
        }
        if (items.length >= MAX_QUOTE_ITEMS) return false;
        set({ items: [...items, item] });
        return true;
      },
      update: (id, patch) => set((s) => ({ items: s.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) })),
      remove: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
      clear: () => set({ items: [] }),
    }),
    { name: 'quote-list' },
  ),
);
