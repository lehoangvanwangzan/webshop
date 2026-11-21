/**
 * Lưu sản phẩm & tiến độ trong IndexedDB của extension (dữ liệu lớn: ~3.000 sản phẩm × mô tả HTML).
 * - products: mỗi sản phẩm 1 bản ghi, khoá = url
 * - jobs: danh sách link của lần thu thập (ghi 1 lần) + tiến độ (ghi sau mỗi sản phẩm)
 */

const DB_NAME = 'viettuans-scraper';
const DB_VERSION = 1;

let dbPromise = null;

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('products')) db.createObjectStore('products', { keyPath: 'url' });
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function run(storeName, mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const request = fn(tx.objectStore(storeName));
    // Lấy request.result kể cả khi là undefined (get() với khoá chưa có)
    tx.oncomplete = () => resolve(request instanceof IDBRequest ? request.result : request);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const db = {
  saveProduct: (product) => run('products', 'readwrite', (s) => s.put(product)),
  getProduct: (url) => run('products', 'readonly', (s) => s.get(url)),
  allProducts: () => run('products', 'readonly', (s) => s.getAll()),
  allProductUrls: () => run('products', 'readonly', (s) => s.getAllKeys()),
  countProducts: () => run('products', 'readonly', (s) => s.count()),
  deleteProduct: (url) => run('products', 'readwrite', (s) => s.delete(url)),
  clearProducts: () => run('products', 'readwrite', (s) => s.clear()),

  getMeta: (key) => run('meta', 'readonly', (s) => s.get(key)),
  setMeta: (key, value) => run('meta', 'readwrite', (s) => s.put(value, key)),
  deleteMeta: (key) => run('meta', 'readwrite', (s) => s.delete(key)),
};
