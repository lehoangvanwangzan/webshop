import { BadRequestException } from '@nestjs/common';
import { diskStorage } from 'multer';
import { extname, join } from 'path';
import { existsSync, unlinkSync } from 'fs';

const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

/** Cấu hình multer lưu file vào picture/user/ */
const avatarStorage = diskStorage({
  destination: join(process.cwd(), 'picture', 'user'),
  filename: (_req, file, cb) => {
    const ext = extname(file.originalname).toLowerCase() || '.jpg';
    const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    cb(null, `${unique}${ext}`);
  },
});

const avatarFileFilter = (
  _req: unknown,
  file: Express.Multer.File,
  cb: (err: Error | null, accept: boolean) => void,
) => {
  if (!ALLOWED_MIME.includes(file.mimetype)) {
    cb(
      new BadRequestException('Chỉ chấp nhận ảnh JPEG, PNG, WebP hoặc GIF'),
      false,
    );
  } else {
    cb(null, true);
  }
};

/** Xoá file vật lý cũ nếu tồn tại */
export function deleteOldFile(avatarUrl: string | null | undefined) {
  if (!avatarUrl) return;
  try {
    // avatarUrl dạng /picture/user/xxx.jpg
    const filePath = join(process.cwd(), avatarUrl);
    if (existsSync(filePath)) unlinkSync(filePath);
  } catch {
    /* bỏ qua lỗi xoá file */
  }
}

/** Tuỳ chọn multer dùng chung cho upload avatar (admin & trang hồ sơ) */
export const avatarUploadOptions = {
  storage: avatarStorage,
  fileFilter: avatarFileFilter,
  limits: { fileSize: MAX_SIZE_BYTES },
};
