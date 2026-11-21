import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@features': path.resolve(__dirname, './src/features'),
      '@shared': path.resolve(__dirname, './src/shared'),
      '@layouts': path.resolve(__dirname, './src/layouts'),
      '@routes': path.resolve(__dirname, './src/routes'),
    },
  },
  server: {
    // Cho phép máy khác trong mạng truy cập bằng IP (http://<IP máy này>:5173)
    host: true,
    port: 5173,
    // API & ảnh đi qua Vite → trình duyệt chỉ cần gọi cổng 5173, vào bằng IP nào cũng chạy
    proxy: {
      '/api': 'http://localhost:3000',
      '/picture': 'http://localhost:3000',
      '/sitemap.xml': 'http://localhost:3000',
    },
  },
})
