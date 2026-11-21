import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const MAX_COMPARE = 4;

export interface CompareItem {
  id: number;
  slug: string;
  name: string;
  image_url: string | null;
  category_id: number;
}

interface CompareStore {
  items: CompareItem[];
  /** Thêm / bỏ; trả về lý do nếu không thêm được */
  toggle: (item: CompareItem) => 'added' | 'removed' | 'full';
  remove: (id: number) => void;
  clear: () => void;
}

/** Danh sách sản phẩm đang chọn để so sánh — lưu trong trình duyệt */
export const useCompareStore = create<CompareStore>()(
  persist(
    (set, get) => ({
      items: [],
      toggle: (item) => {
        const { items } = get();
        if (items.some((i) => i.id === item.id)) {
          set({ items: items.filter((i) => i.id !== item.id) });
          return 'removed';
        }
        if (items.length >= MAX_COMPARE) return 'full';
        set({ items: [...items, item] });
        return 'added';
      },
      remove: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
      clear: () => set({ items: [] }),
    }),
    { name: 'compare-products' },
  ),
);
