import { Crawler } from './lib/crawler.js';
import { db } from './lib/db.js';
import { exportCsv, exportJson } from './lib/exporter.js';
import { isAllowedUrl } from './lib/parser.js';

const $ = (id) => document.getElementById(id);
const crawler = new Crawler();
const PAGE_SIZE = 100;

let products = [];
let shown = PAGE_SIZE;

/* ─── Tuỳ chọn (nhớ giữa các lần mở) ─── */

const OPTIONS_KEY = 'vt-options';
try {
  const saved = JSON.parse(localStorage.getItem(OPTIONS_KEY) || '{}');
  if (saved.delay) $('delay').value = saved.delay;
  if (typeof saved.skipExisting === 'boolean') $('skip-existing').checked = saved.skipExisting;
} catch { /* bỏ qua */ }

function readOptions() {
  const delay = Math.min(30, Math.max(1, Number($('delay').value) || 1.5));
  $('delay').value = delay;
  const options = { delayMs: delay * 1000, skipExisting: $('skip-existing').checked };
  try {
    localStorage.setItem(OPTIONS_KEY, JSON.stringify({ delay, skipExisting: options.skipExisting }));
  } catch { /* bỏ qua */ }
  return options;
}

/* ─── Bảng dữ liệu ─── */

const formatPrice = (p) =>
  p.price ? `${p.price.toLocaleString('vi-VN')}đ` : `<span class="price-contact">${escapeHtml(p.price_text ?? 'Liên hệ')}</span>`;

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function filtered() {
  const q = $('search').value.trim().toLowerCase();
  if (!q) return products;
  return products.filter((p) =>
    [p.name, p.sku, p.brand, ...(p.category_path ?? [])].some((v) => v && v.toLowerCase().includes(q)),
  );
}

function renderTable() {
  const list = filtered();
  $('rows').innerHTML = list
    .slice(0, shown)
    .map(
      (p) => `<tr>
        <td><a href="${escapeHtml(p.url)}" target="_blank" rel="noreferrer">${escapeHtml(p.name)}</a></td>
        <td>${escapeHtml(p.sku ?? '')}</td>
        <td>${escapeHtml(p.brand ?? '')}</td>
        <td>${escapeHtml((p.category_path ?? []).join(' › '))}</td>
        <td class="num">${formatPrice(p)}</td>
        <td class="num">${p.images?.length ?? 0}</td>
        <td class="num">${p.specs?.length ?? 0}</td>
      </tr>`,
    )
    .join('');
  $('total').textContent = `(${products.length.toLocaleString('vi-VN')}${list.length !== products.length ? `, đang lọc ${list.length.toLocaleString('vi-VN')}` : ''})`;
  $('empty').hidden = products.length > 0;
  $('more-btn').hidden = list.length <= shown;
  $('more-btn').textContent = `Xem thêm (còn ${(list.length - shown).toLocaleString('vi-VN')})`;
  ['export-csv', 'export-csv-lite', 'export-json', 'clear-btn'].forEach((id) => ($(id).disabled = products.length === 0));
}

async function loadProducts() {
  products = (await db.allProducts()).sort((a, b) => (b.scraped_at ?? '').localeCompare(a.scraped_at ?? ''));
  renderTable();
}

$('search').addEventListener('input', () => {
  shown = PAGE_SIZE;
  renderTable();
});
$('more-btn').addEventListener('click', () => {
  shown += PAGE_SIZE;
  renderTable();
});

/* ─── Việc dang dở ─── */

async function refreshResume() {
  const job = await db.getMeta('job');
  const pending = job && job.cursor < job.urls.length;
  $('resume').hidden = !pending;
  if (pending) {
    $('resume-text').textContent = `${job.label}: đã xong ${job.cursor.toLocaleString('vi-VN')}/${job.urls.length.toLocaleString('vi-VN')} link (${job.fail} lỗi). Bạn có thể tiếp tục từ chỗ đã dừng.`;
  }
}

$('discard-btn').addEventListener('click', async () => {
  await db.deleteMeta('job');
  refreshResume();
});

/* ─── Bắt đầu / điều khiển ─── */

function setRunning(running) {
  ['url-btn', 'sitemap-btn', 'resume-btn', 'discard-btn', 'clear-btn'].forEach((id) => ($(id).disabled = running));
  $('pause-btn').disabled = !running;
  $('stop-btn').disabled = !running;
  if (running) $('progress-panel').hidden = false;
}

async function start(source) {
  const job = await db.getMeta('job');
  if (source.type !== 'resume' && job && job.cursor < job.urls.length) {
    if (!confirm('Đang có việc thu thập dang dở. Bắt đầu việc mới sẽ bỏ việc cũ (dữ liệu đã lưu vẫn giữ nguyên). Tiếp tục?')) return;
  }
  crawler.options = readOptions();
  $('errors').hidden = true;
  $('errors-list').innerHTML = '';
  $('resume').hidden = true;
  setRunning(true);
  $('pause-btn').textContent = 'Tạm dừng';
  await crawler.run(source);
}

$('url-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const url = $('url-input').value.trim();
  if (!isAllowedUrl(url)) {
    $('url-input').setCustomValidity('Chỉ nhận link trang sản phẩm hoặc danh mục trên https://viettuans.vn');
    $('url-input').reportValidity();
    return;
  }
  start({ type: 'url', url });
});
$('url-input').addEventListener('input', () => $('url-input').setCustomValidity(''));

$('sitemap-btn').addEventListener('click', () => {
  if (confirm('Thu thập toàn bộ khoảng 3.000 sản phẩm sẽ mất 1–2 giờ. Giữ tab này mở trong lúc chạy. Bắt đầu?')) {
    start({ type: 'sitemap' });
  }
});
$('resume-btn').addEventListener('click', () => start({ type: 'resume' }));

$('pause-btn').addEventListener('click', () => {
  if (crawler.paused) {
    crawler.resume();
    $('pause-btn').textContent = 'Tạm dừng';
  } else {
    crawler.pause();
    $('pause-btn').textContent = 'Tiếp tục';
  }
});
$('stop-btn').addEventListener('click', () => crawler.stop());

window.addEventListener('beforeunload', (e) => {
  if (crawler.running) e.preventDefault();
});

/* ─── Sự kiện từ crawler ─── */

crawler.addEventListener('status', (e) => {
  $('status').textContent = e.detail.message;
});

crawler.addEventListener('progress', (e) => {
  const { done, total, ok, fail, current } = e.detail;
  $('progress').max = Math.max(total, 1);
  $('progress').value = done;
  $('progress-detail').textContent = `${done.toLocaleString('vi-VN')}/${total.toLocaleString('vi-VN')} link · ${ok.toLocaleString('vi-VN')} thành công · ${fail.toLocaleString('vi-VN')} lỗi`;
  $('current').textContent = current ?? '';
});

crawler.addEventListener('product', (e) => {
  const { product } = e.detail;
  products = [product, ...products.filter((p) => p.url !== product.url)];
  renderTable();
});

crawler.addEventListener('finished', (e) => {
  const { ok, fail, skipped = 0, stopped, cancelled, error, errors = [] } = e.detail;
  setRunning(false);
  $('current').textContent = '';
  const skippedNote = skipped ? ` Bỏ qua ${skipped} sản phẩm đã có.` : '';
  $('status').textContent = cancelled
    ? 'Đã huỷ trước khi bắt đầu tải sản phẩm.'
    : error
    ? `Không thu thập được: ${error}`
    : stopped
      ? `Đã dừng: ${ok} sản phẩm đã lưu, ${fail} lỗi. Bấm "Tiếp tục thu thập" để chạy tiếp.`
      : ok + fail === 0 && skipped
        ? `Tất cả ${skipped} sản phẩm của link này đã có sẵn. Bỏ chọn "Bỏ qua sản phẩm đã thu thập" nếu muốn cập nhật lại giá.`
        : `Hoàn tất: ${ok} sản phẩm đã lưu, ${fail} lỗi.${skippedNote}`;
  if (errors.length) {
    $('errors').hidden = false;
    $('errors-summary').textContent = `Xem ${errors.length} link lỗi`;
    $('errors-list').innerHTML = errors
      .map((er) => `<li><a href="${escapeHtml(er.url)}" target="_blank" rel="noreferrer">${escapeHtml(er.url)}</a> — ${escapeHtml(er.message)}</li>`)
      .join('');
  }
  refreshResume();
});

/* ─── Xuất & xoá ─── */

$('export-csv').addEventListener('click', () => exportCsv(filtered()));
$('export-csv-lite').addEventListener('click', () => exportCsv(filtered(), { includeDescription: false }));
$('export-json').addEventListener('click', () => exportJson(filtered()));
$('clear-btn').addEventListener('click', async () => {
  if (!confirm(`Xoá toàn bộ ${products.length} sản phẩm đã lưu trong trình duyệt?`)) return;
  await db.clearProducts();
  await loadProducts();
});

/* ─── Khởi động ─── */

setRunning(false);
await loadProducts();
await refreshResume();

// Mở từ popup "Thu thập trang đang mở" → tự chạy
const collect = new URLSearchParams(location.search).get('collect');
if (collect) {
  history.replaceState(null, '', location.pathname);
  $('url-input').value = collect;
  start({ type: 'url', url: collect });
}
