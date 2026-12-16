// Cầu nối trang quản trị WebShop (localhost) ↔ extension.
// Trang gửi: window.postMessage({ source: 'webshop', type: 'SHOPEE_FILL', job }, location.origin)
(() => {
  const VERSION = chrome.runtime.getManifest().version;
  // Cho trang biết extension đã cài
  document.documentElement.dataset.webshopShopeeExt = VERSION;

  window.addEventListener('message', async (ev) => {
    if (ev.source !== window || ev.origin !== location.origin) return;
    const msg = ev.data;
    if (!msg || msg.source !== 'webshop' || msg.type !== 'SHOPEE_FILL') return;
    let reply;
    try {
      reply = await chrome.runtime.sendMessage({ type: 'START_JOB', job: msg.job, origin: location.origin });
    } catch (e) {
      reply = { ok: false, error: String(e?.message || e) };
    }
    window.postMessage({ source: 'webshop-shopee-ext', type: 'SHOPEE_FILL_RESULT', requestId: msg.requestId, ...reply }, location.origin);
  });
})();
