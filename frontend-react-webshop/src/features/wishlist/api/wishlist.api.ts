import apiClient from '@shared/lib/axios';
import type { ApiResponse } from '@shared/types/api.types';
import type { Product } from '@features/products/types/products.types';

export interface WishlistEntry {
  id: number;
  added_at: string;
  product: Product;
}

export const wishlistApi = {
  getItems: async () => {
    const { data } = await apiClient.get<ApiResponse<WishlistEntry[]>>('/wishlist');
    return data.data;
  },
  getIds: async () => {
    const { data } = await apiClient.get<ApiResponse<number[]>>('/wishlist/ids');
    return data.data;
  },
  add: async (productId: number) => {
    const { data } = await apiClient.post<ApiResponse<number[]>>(`/wishlist/${productId}`);
    return data.data;
  },
  remove: async (productId: number) => {
    const { data } = await apiClient.delete<ApiResponse<number[]>>(`/wishlist/${productId}`);
    return data.data;
  },
};
