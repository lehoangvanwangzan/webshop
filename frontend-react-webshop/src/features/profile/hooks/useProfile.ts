import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@features/auth/stores/auth.store';
import type { AuthUser } from '@features/auth/types/auth.types';
import { profileApi } from '../api/profile.api';
import type { UpdateProfilePayload, ChangePasswordPayload } from '../types/profile.types';

/** Key theo user để đổi tài khoản không thấy hồ sơ của người trước */
const useProfileKey = () => {
  const userId = useAuthStore((s) => s.user?.id);
  return ['profile', userId] as const;
};

/** Đồng bộ tên / avatar mới vào auth store để header hiển thị đúng ngay */
function useSyncAuthUser() {
  return (changes: Partial<AuthUser>) => {
    const { user, token, setAuth } = useAuthStore.getState();
    if (user && token) setAuth({ ...user, ...changes }, token);
  };
}

export function useProfile() {
  return useQuery({ queryKey: useProfileKey(), queryFn: profileApi.get });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  const key = useProfileKey();
  const syncAuthUser = useSyncAuthUser();
  return useMutation({
    mutationFn: (payload: UpdateProfilePayload) => profileApi.update(payload),
    onSuccess: (profile) => {
      qc.setQueryData(key, profile);
      syncAuthUser({ full_name: profile.full_name });
    },
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (payload: ChangePasswordPayload) => profileApi.changePassword(payload),
  });
}

export function useUploadAvatar() {
  const qc = useQueryClient();
  const key = useProfileKey();
  const syncAuthUser = useSyncAuthUser();
  return useMutation({
    mutationFn: (file: File) => profileApi.uploadAvatar(file),
    onSuccess: ({ avatar_url }) => {
      qc.invalidateQueries({ queryKey: key });
      syncAuthUser({ avatar_url });
    },
  });
}

export function useRemoveAvatar() {
  const qc = useQueryClient();
  const key = useProfileKey();
  const syncAuthUser = useSyncAuthUser();
  return useMutation({
    mutationFn: () => profileApi.removeAvatar(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: key });
      syncAuthUser({ avatar_url: undefined });
    },
  });
}
