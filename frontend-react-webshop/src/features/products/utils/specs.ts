import type { ProductSpec } from '../types/products.types';

/**
 * Đọc bảng thông số dán vào: mỗi dòng "Tên: Giá trị" hoặc 2 cột cách nhau bằng Tab
 * (copy từ Excel / bảng trên website). Bỏ dòng tiêu đề "Thuộc tính / Thông số".
 */
export function parseSpecText(text: string): ProductSpec[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.includes('\t') ? line.split('\t') : line.split(/:(.*)/s);
      return { name: (parts[0] ?? '').trim(), value: (parts.slice(1).join(' ') ?? '').trim() };
    })
    .filter((s) => s.name && s.value && !/^thuộc tính$/i.test(s.name));
}
