const NEW_URL = 'https://banhang.shopee.vn/portal/product/new';
const $ = (id) => document.getElementById(id);

(async () => {
  const { job } = (await chrome.runtime.sendMessage({ type: 'LAST_JOB_SUMMARY' })) || {};
  if (job) {
    const el = $('job');
    el.textContent = '';
    const b = document.createElement('b');
    b.textContent = job.sku || '';
    el.append(b, document.createElement('br'), job.name, document.createElement('br'),
      `${job.imageCount} ảnh · ${new Date(job.created).toLocaleString('vi-VN')}${job.done ? ' · đã điền' : ''}`);
  }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const onNew = tab?.url?.startsWith(NEW_URL);
  $('refill').disabled = !(job && onNew);
  if (job && !onNew) $('refill').textContent = 'Mở trang Thêm sản phẩm rồi bấm lại';
  $('refill').onclick = async () => {
    await chrome.tabs.sendMessage(tab.id, { type: 'FILL_NOW' });
    window.close();
  };
  $('open-new').onclick = () => chrome.tabs.create({ url: NEW_URL });
})();
