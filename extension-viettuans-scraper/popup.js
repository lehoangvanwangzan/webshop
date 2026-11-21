import { isAllowedUrl, normalizeUrl } from './lib/parser.js';
import { db } from './lib/db.js';

const hint = document.getElementById('hint');
const collectBtn = document.getElementById('collect-current');

/** Mở (hoặc chuyển sang) tab bảng điều khiển, kèm link cần thu thập nếu có */
async function openDashboard(url) {
  const base = chrome.runtime.getURL('dashboard.html');
  const target = url ? `${base}?collect=${encodeURIComponent(url)}` : base;
  const [existing] = await chrome.tabs.query({ url: `${base}*` });
  if (existing && !url) {
    await chrome.tabs.update(existing.id, { active: true });
    await chrome.windows.update(existing.windowId, { focused: true });
  } else if (existing) {
    await chrome.tabs.update(existing.id, { active: true, url: target });
  } else {
    await chrome.tabs.create({ url: target });
  }
  window.close();
}

document.getElementById('open-dashboard').addEventListener('click', () => openDashboard());

const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
if (tab?.url && isAllowedUrl(tab.url) && new URL(tab.url).pathname !== '/') {
  const url = normalizeUrl(tab.url);
  hint.textContent = 'Trang Việt Tuấn đang mở có thể là một sản phẩm hoặc một danh mục — extension sẽ tự nhận biết.';
  collectBtn.textContent = 'Thu thập trang đang mở';
  collectBtn.hidden = false;
  collectBtn.addEventListener('click', () => openDashboard(url));
} else {
  hint.textContent = 'Mở một trang sản phẩm hoặc danh mục trên viettuans.vn để thu thập nhanh, hoặc dùng bảng điều khiển để thu thập toàn bộ.';
}

const count = await db.countProducts();
document.getElementById('count').textContent = `Đã lưu ${count.toLocaleString('vi-VN')} sản phẩm`;
