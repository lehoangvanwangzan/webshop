// Nhận yêu cầu từ trang WebShop → tải ảnh → lưu "job" → mở trang Thêm sản phẩm Shopee.
// Content script trên Shopee hỏi lại job theo tabId để điền form.

const NEW_PRODUCT_URL = 'https://banhang.shopee.vn/portal/product/new';
const MAX_IMAGES = 9;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const JOB_TTL_MS = 30 * 60 * 1000;

const isLocalOrigin = (u) => {
  try {
    const { protocol, hostname } = new URL(u);
    return protocol === 'http:' && (hostname === 'localhost' || hostname === '127.0.0.1');
  } catch {
    return false;
  }
};

const str = (v, max) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, max);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);

/** Chỉ giữ các trường cần thiết, đúng kiểu */
function sanitizeJob(job) {
  if (!job || typeof job !== 'object') throw new Error('Dữ liệu sản phẩm không hợp lệ');
  const out = {
    product_id: num(job.product_id),
    name: str(job.name, 120).trim(),
    description: str(job.description, 3000),
    price: num(job.price),
    stock: num(job.stock),
    sku: str(job.sku, 100),
    brand: str(job.brand, 100).trim(),
    weight_g: num(job.weight_g),
    length: num(job.length),
    width: num(job.width),
    height: num(job.height),
    image_urls: Array.isArray(job.image_urls) ? job.image_urls.filter((u) => typeof u === 'string').slice(0, MAX_IMAGES) : [],
    warranty_months: num(job.warranty_months),
    // Thông số kỹ thuật → "Thông tin chi tiết" trên Shopee
    specs: (Array.isArray(job.specs) ? job.specs : [])
      .slice(0, 100)
      .map((s) => ({ name: str(s?.name, 150).trim(), value: str(s?.value, 1000).trim() }))
      .filter((s) => s.name && s.value),
    // Phân loại hàng: không có → 1 phân loại là chính sản phẩm
    models: (Array.isArray(job.models) ? job.models : [])
      .slice(0, 50)
      .map((m) => ({
        name: str(m?.name, 20).trim(),
        price: num(m?.price),
        stock: num(m?.stock),
        sku: str(m?.sku, 100).trim(),
        image_index: num(m?.image_index) ?? 0,
      }))
      .filter((m) => m.name),
  };
  if (!out.models.length) {
    out.models = [{ name: (out.sku || 'Mặc định').slice(0, 20), price: out.price, stock: out.stock, sku: out.sku, image_index: 0 }];
  }
  if (out.name.length < 10) throw new Error('Tên sản phẩm cần tối thiểu 10 ký tự');
  return out;
}

async function toDataUrl(url) {
  const res = await fetch(url, { credentials: 'omit' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const type = res.headers.get('content-type') || '';
  if (!type.startsWith('image/')) throw new Error(`không phải ảnh (${type})`);
  const buf = await res.arrayBuffer();
  if (buf.byteLength > MAX_IMAGE_BYTES) throw new Error('ảnh quá lớn');
  let bin = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${type.split(';')[0]};base64,${btoa(bin)}`;
}

async function startJob(rawJob, origin) {
  if (!isLocalOrigin(origin)) throw new Error('Chỉ nhận yêu cầu từ trang WebShop chạy trên localhost');
  const job = sanitizeJob(rawJob);

  const images = [];
  const warnings = [];
  for (const u of job.image_urls) {
    let abs;
    try {
      abs = new URL(u, origin).toString();
    } catch {
      continue;
    }
    if (!isLocalOrigin(abs)) {
      warnings.push(`Bỏ ảnh ngoài WebShop: ${abs}`);
      continue;
    }
    try {
      images.push(await toDataUrl(abs));
    } catch (e) {
      warnings.push(`Không tải được ảnh ${abs}: ${e.message}`);
    }
  }
  delete job.image_urls;

  const tab = await chrome.tabs.create({ url: NEW_PRODUCT_URL, active: true });
  const record = { ...job, images, warnings, tabId: tab.id, created: Date.now(), done: false };
  await chrome.storage.local.set({ lastJob: record });
  return { ok: true, images: images.length, warnings };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    switch (msg?.type) {
      case 'START_JOB':
        // Chỉ chấp nhận từ content script webshop-bridge (sender.url là localhost)
        if (!sender.tab || !isLocalOrigin(sender.url || '')) throw new Error('Nguồn yêu cầu không hợp lệ');
        return startJob(msg.job, new URL(sender.url).origin);

      case 'GET_JOB': {
        // Content script Shopee hỏi: tab này có job chờ điền không?
        const { lastJob } = await chrome.storage.local.get('lastJob');
        if (!lastJob) return { job: null };
        const fresh = Date.now() - lastJob.created < JOB_TTL_MS;
        const forThisTab = lastJob.tabId === sender.tab?.id;
        if (msg.force || (forThisTab && fresh && !lastJob.done)) return { job: lastJob };
        return { job: null };
      }

      case 'JOB_DONE': {
        const { lastJob } = await chrome.storage.local.get('lastJob');
        if (lastJob) await chrome.storage.local.set({ lastJob: { ...lastJob, done: true } });
        return { ok: true };
      }

      case 'LAST_JOB_SUMMARY': {
        const { lastJob } = await chrome.storage.local.get('lastJob');
        if (!lastJob) return { job: null };
        const { images, ...rest } = lastJob;
        return { job: { ...rest, imageCount: images.length } };
      }

      default:
        return { ok: false, error: 'Lệnh không hỗ trợ' };
    }
  })()
    .then(sendResponse)
    .catch((e) => sendResponse({ ok: false, error: String(e?.message || e) }));
  return true;
});
