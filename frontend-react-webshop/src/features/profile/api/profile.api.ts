import apiClient from '@shared/lib/axios';
import type { ApiResponse } from '@shared/types/api.types';
import type { Profile, UpdateProfilePayload, ChangePasswordPayload } from '../types/profile.types';

export const profileApi = {
  get: async () => {
    const { data } = await apiClient.get<ApiResponse<Profile>>('/profile');
    return data.data;
  },
  update: async (payload: UpdateProfilePayload) => {
    const { data } = await apiClient.patch<ApiResponse<Profile>>('/profile', payload);
    return data.data;
  },
  changePassword: async (payload: ChangePasswordPayload) => {
    const { data } = await apiClient.patch<ApiResponse<{ success: boolean }>>('/profile/password', payload);
    return data.data;
  },
  uploadAvatar: async (file: File) => {
    const form = new FormData();
    form.append('avatar', file);
    const { data } = await apiClient.patch<ApiResponse<{ avatar_url: string }>>('/profile/avatar', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data.data;
  },
  removeAvatar: async () => {
    const { data } = await apiClient.delete<ApiResponse<{ avatar_url: null }>>('/profile/avatar');
    return data.data;
  },
};
