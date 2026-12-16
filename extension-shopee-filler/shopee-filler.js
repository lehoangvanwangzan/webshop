// Tự điền form "Thêm 1 sản phẩm mới" trên banhang.shopee.vn.
// Không bao giờ bấm Lưu — người dùng tự kiểm tra và lưu.
(() => {
  if (window.__webshopShopeeFiller) return;
  window.__webshopShopeeFiller = true;

  const NEW_PATH = '/portal/product/new';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const field = (id) => document.querySelector(`[data-product-edit-field-unique-id="${id}"]`);
  const visible = (el) => !!el && el.offsetParent !== null;

  async function waitFor(fn, timeout = 30000, step = 300) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const v = fn();
      if (v) return v;
      await sleep(step);
    }
    return null;
  }

  /* ─── Bảng trạng thái nổi ─── */

  let panel;
  function ui() {
    if (panel && document.body.contains(panel)) return panel;
    panel = document.createElement('div');
    panel.style.cssText =
      'position:fixed;right:16px;bottom:16px;z-index:2147483647;width:340px;max-height:60vh;overflow:auto;' +
      'background:#fff;border:1px solid #ee4d2d;border-radius:8px;box-shadow:0 6px 24px rgba(0,0,0,.18);' +
      'font:13px/1.45 system-ui,"Segoe UI",sans-serif;color:#222;padding:12px 14px';
    panel.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">' +
      '<b style="color:#ee4d2d">WebShop → Shopee</b>' +
      '<span><button data-act="refill" style="margin-right:6px;cursor:pointer">Điền lại</button>' +
      '<button data-act="close" style="cursor:pointer">✕</button></span></div><div data-log></div>';
    panel.querySelector('[data-act=close]').onclick = () => panel.remove();
    panel.querySelector('[data-act=refill]').onclick = () => run(true);
    document.body.appendChild(panel);
    return panel;
  }
  function log(text, kind = 'info') {
    const color = { info: '#444', ok: '#15803d', warn: '#b45309', err: '#b91c1c' }[kind];
    const line = document.createElement('div');
    line.style.color = color;
    line.textContent = (kind === 'ok' ? '✓ ' : kind === 'warn' ? '⚠ ' : kind === 'err' ? '✕ ' : '• ') + text;
    ui().querySelector('[data-log]').appendChild(line);
  }
  function clearLog() {
    ui().querySelector('[data-log]').innerHTML = '';
  }

  /* ─── Thao tác form (Vue): đặt value bằng setter gốc + phát sự kiện ─── */

  const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  function setInput(input, value) {
    input.focus();
    valueSetter.call(input, String(value));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.dispatchEvent(new Event('blur', { bubbles: true }));
  }
  function fillField(id, value, label) {
    if (value === null || value === undefined || value === '') return;
    const input = field(id)?.querySelector('input:not([type=file]):not([type=checkbox]):not([type=radio])');
    if (!input) return log(`Không thấy ô ${label}`, 'warn');
    setInput(input, value);
    log(`${label}: ${value}`, 'ok');
  }
  const buttonByText = (text) =>
    [...document.querySelectorAll('button')].find((b) => visible(b) && b.innerText.trim() === text);
  const isDisabled = (b) => b.disabled || /--disabled/.test(b.className);

  /* ─── Ảnh: chuyển về JPEG vuông nền trắng (Shopee yêu cầu tỷ lệ 1:1) ─── */

  async function toSquareJpeg(dataUrl, i) {
    const blob = await (await fetch(dataUrl)).blob();
    const bmp = await createImageBitmap(blob);
    const side = Math.min(Math.max(bmp.width, bmp.height, 500), 2000);
    const scale = Math.min(side / bmp.width, side / bmp.height);
    const w = Math.round(bmp.width * scale);
    const h = Math.round(bmp.height * scale);
    const c = document.createElement('canvas');
    c.width = c.height = side;
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, side, side);
    g.drawImage(bmp, (side - w) / 2, (side - h) / 2, w, h);
    const out = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
    return new File([out], `webshop-${i + 1}.jpg`, { type: 'image/jpeg' });
  }

  async function uploadImages(job) {
    // Khung ảnh render sau ô tên → chờ
    const input = await waitFor(() => field('images')?.querySelector('input[type=file]'), 15000);
    const box = field('images');
    if (!input || !box) return log('Không thấy ô tải ảnh', 'warn');
    if (!job.images?.length) return log('Sản phẩm không có ảnh — hãy tự thêm ảnh', 'warn');
    // Bộ đếm "Thêm hình ảnh (n/9)" của Shopee
    const counter = () => Number(box.innerText.match(/\((\d+)\/\d+\)/)?.[1] ?? 0);
    const before = counter();
    const room = 9 - before;
    if (room <= 0) return log('Khung ảnh đã đủ 9 ảnh — bỏ qua tải ảnh', 'warn');

    // Shopee bị treo khi nhận nhiều file một lúc → tải từng ảnh, chờ xong mới tải ảnh tiếp
    const busy = () => [...box.querySelectorAll('[class*=loading], [class*=uploading], .eds-progress')].some(visible);
    const total = Math.min(job.images.length, room);
    for (let i = 0; i < total; i++) {
      let file;
      try {
        file = await toSquareJpeg(job.images[i], i);
      } catch (e) {
        log(`Ảnh ${i + 1} lỗi: ${e.message}`, 'warn');
        continue;
      }
      const target = counter() + 1;
      const fileInput = box.querySelector('input[type=file]') || input;
      const dt = new DataTransfer();
      dt.items.add(file);
      fileInput.files = dt.files;
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
      await sleep(500);
      const ok = await waitFor(() => counter() >= target && !busy(), 60000, 400);
      log(ok ? `Ảnh ${i + 1}/${total} đã tải` : `Ảnh ${i + 1}/${total} tải quá lâu — kiểm tra lại`, ok ? 'ok' : 'warn');
      if (!ok) break;
    }
  }

  /* ─── Mô tả (Quill editor) ─── */

  function fillDescription(text) {
    const ed = field('description')?.querySelector('.ql-editor');
    if (!ed) return log('Không thấy ô mô tả', 'warn');
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const lines = text.split('\n');
    ed.innerHTML = lines.map((l) => (l.trim() ? `<p>${esc(l)}</p>` : '<p><br></p>')).join('');
    ed.dispatchEvent(new Event('input', { bubbles: true }));
    log(`Mô tả: ${text.length} ký tự`, 'ok');
  }

  /* ─── Thương hiệu (dropdown có ô tìm kiếm) ─── */

  async function selectBrand(name) {
    if (!name) return log('Sản phẩm chưa có thương hiệu — hãy tự chọn', 'warn');
    const box = field('brandAndAttributes');
    if (!box) return log('Không thấy ô Thương hiệu', 'warn');
    const label = [...box.querySelectorAll('*')].find(
      (e) => e.children.length === 0 && norm(e.textContent).replace(/^\*\s*/, '') === 'thương hiệu',
    );
    let item = label;
    while (item && item !== box && !item.querySelector('.eds-selector')) item = item.parentElement;
    const selector = item?.querySelector('.eds-selector') || box.querySelector('.eds-selector');
    if (!selector) return log('Không mở được ô Thương hiệu', 'warn');
    if (norm(selector.innerText) === norm(name)) return log(`Thương hiệu: ${selector.innerText.trim()}`, 'ok');

    selector.scrollIntoView({ block: 'center' });
    (selector.querySelector('.eds-selector__inner') || selector).click();
    const search = await waitFor(
      () =>
        [...document.querySelectorAll('.eds-dropdown-menu input, .eds-popover input')].find(
          (i) => visible(i) && i.type !== 'checkbox',
        ),
      5000,
    );
    if (!search) return log('Không thấy ô tìm thương hiệu', 'warn');
    setInput(search, name);
    const want = norm(name);
    const opt = await waitFor(
      () => [...document.querySelectorAll('.eds-dropdown-menu .eds-option')].find((o) => visible(o) && norm(o.innerText) === want),
      6000,
    );
    if (opt) {
      opt.click();
      log(`Thương hiệu: ${opt.innerText.trim()}`, 'ok');
    } else {
      document.body.click();
      log(`Shopee không có thương hiệu "${name}" — hãy tự chọn (hoặc "No brand")`, 'warn');
    }
    await sleep(500);
  }

  /* ─── Giá / kho: sản phẩm thường hoặc có phân loại (Shopee có thể tự thêm phân loại) ─── */

  function fillPriceStock(job) {
    const price = job.price > 0 ? Math.round(job.price) : '';
    const stock = job.stock ?? '';
    if (field('price')) {
      fillField('price', price, 'Giá');
      fillField('stock', stock, 'Kho hàng');
      return;
    }
    const models = (prefix) =>
      [...document.querySelectorAll(`[data-product-edit-field-unique-id^="${prefix}"]`)]
        .map((f) => f.querySelector('input'))
        .filter(Boolean);
    const prices = models('priceModel_');
    const stocks = models('stockModel_');
    if (!prices.length) return log('Không thấy ô Giá', 'warn');

    const options = [...(field('variation')?.querySelectorAll('input') ?? [])]
      .map((i) => i.value.trim())
      .filter((v) => v && v !== 'model');
    log(
      `Shopee đã tự thêm ${prices.length} phân loại${options.length ? ` (${options.join(', ')})` : ''} — ` +
        'nếu không đúng, xoá nhóm phân loại rồi bấm "Điền lại"',
      'warn',
    );
    if (price !== '') prices.forEach((i) => setInput(i, price));
    if (stock !== '') stocks.forEach((i) => setInput(i, stock));
    log(`Giá ${price} / kho ${stock} cho ${prices.length} phân loại`, 'ok');
  }

  /* ─── Đặt giá trị cho input/textarea bất kỳ ─── */

  function setValue(el, value) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    el.focus();
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, String(value));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }

  /* ─── Thông tin chi tiết: thông số WebShop → thuộc tính Shopee ─── */

  const PLACEHOLDER = /^(vui lòng chọn|please select)?$/i;
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, (c) => `\\${c}`);
  const spec = (job, re) => job.specs.find((s) => re.test(s.name));
  const firstNum = (t) => t?.match(/\d+(?:[.,]\d+)?/)?.[0]?.replace(',', '.');
  const findOpt = (opts, re) => opts.find((o) => re.test(o));
  const exactOpt = (opts, v) => opts.find((o) => norm(o) === norm(v));

  // Chuẩn Wi-Fi: [có trong thông số, khớp với tên lựa chọn Shopee]
  const WIFI = [
    [/802\.11ax|wi-?fi\s?6/i, /802\.11ax|wi-?fi\s?6/i],
    [/802\.11ac|wi-?fi\s?5/i, /802\.11ac|wi-?fi\s?ac|wi-?fi\s?5/i],
    [/802\.11n\b|wi-?fi\s?4|2\.4\s?ghz/i, /802\.11n\b|wi-?fi\s?n\b|wi-?fi\s?4/i],
    [/bluetooth/i, /bluetooth/i],
    [/\b(4g|lte)\b/i, /^4g\b/i],
    [/\b3g\b/i, /^3g\b/i],
  ];

  /**
   * Quy tắc theo tên thuộc tính Shopee (tiếng Việt). pick(job, opts, corpus) trả tên lựa chọn (hoặc mảng nếu chọn nhiều);
   * text(job) trả giá trị cho ô nhập.
   */
  const RULES = [
    {
      label: /^loại an?ten|^loại ăng/,
      pick: (job, opts, corpus) => {
        const t = spec(job, /antenna|an?ten|ăng/i)?.value || corpus;
        if (/built-?in|integrated|internal|tích hợp|ngầm|bên trong/i.test(t)) return findOpt(opts, /tích hợp|built|internal|ngầm|trong/i);
        if (/external|detachable|ngoài|rời/i.test(t)) return findOpt(opts, /riêng|rời|ngoài|external/i);
      },
    },
    {
      label: /^số an?ten|^số ăng/,
      pick: (job, opts) => {
        const t = spec(job, /antenna|an?ten|ăng/i)?.value || '';
        const n = t.match(/(\d+)\s*(?:x\s*)?(?:built-?in|internal|external|omni\S*|dipole|antennas?|an?ten|ăng)/i)?.[1];
        return n && exactOpt(opts, n);
      },
    },
    {
      label: /^số cổng/,
      pick: (job, opts) => {
        const ports = job.specs.filter((s) => /port|cổng/i.test(s.name) && /^\s*\d+\s*$/.test(s.value));
        const lan = ports.find((s) => /lan|10\/100|1000|gigabit|ethernet|rj-?45/i.test(s.name)) || ports[0];
        return lan && exactOpt(opts, String(parseInt(lan.value, 10)));
      },
    },
    {
      label: /mạng không dây|chuẩn wi-?fi|kết nối không dây|wireless/,
      pick: (job, opts, corpus) => opts.filter((o) => WIFI.some(([has, opt]) => opt.test(o) && has.test(corpus))),
    },
    {
      label: /^loại modem/,
      pick: (job, opts, corpus) =>
        opts.filter((o) => (/^cable$/i.test(o) ? /cable modem|docsis/i.test(corpus) : new RegExp(`\\b${escRe(o)}\\b`, 'i').test(corpus))),
    },
    {
      label: /hạn bảo hành|thời gian bảo hành/,
      pick: (job, opts) => {
        const m = job.warranty_months;
        if (m === null || m === undefined) return;
        if (m <= 0) return findOpt(opts, /không bảo hành/i);
        return exactOpt(opts, `${m} tháng`) || (m % 12 === 0 && exactOpt(opts, `${m / 12} năm`));
      },
    },
    {
      label: /^loại bảo hành/,
      pick: (job, opts) =>
        job.warranty_months > 0 ? findOpt(opts, /nhà sản xuất|manufacturer/i) : job.warranty_months === 0 ? findOpt(opts, /không bảo hành/i) : null,
    },
    {
      label: /^item type|^loại thiết bị/,
      pick: (job, opts, corpus) =>
        /router|access point|\bap\b|wi-?fi|modem|mesh|điểm truy cập|bộ phát/i.test(`${job.name} ${spec(job, /type|loại/i)?.value || ''}`)
          ? findOpt(opts, /router|modem|wireless/i)
          : /adapter|cable|bracket|power|nguồn|cáp/i.test(corpus)
            ? findOpt(opts, /accessor|phụ kiện/i)
            : null,
    },
    {
      label: /tốc độ/,
      text: (job) => firstNum((spec(job, /max.*(rate|speed)|tốc độ tối đa/i) || spec(job, /data rate|throughput|speed|tốc độ/i))?.value),
    },
    {
      label: /^kích thước/,
      text: (job) => {
        const s = spec(job, /dimension|kích thước/i);
        if (!s) return;
        const main = s.value.split('(')[0];
        const nums = (main.match(/\d+(?:[.,]\d+)?/g) || []).slice(0, 3);
        const unit = /\bcm\b/i.test(main) ? 'cm' : 'mm';
        return nums.length === 3 ? `${nums.join(' x ')} ${unit}` : main.trim().slice(0, 100);
      },
    },
  ];

  // Thuộc tính không suy ra được từ thông số (chứng nhận nước ngoài, nhà sản xuất…) — không đoán
  const SKIP = /sirim|mcmc|ngày sản xuất|tổ chức|địa chỉ|theo yêu cầu|xuất xứ|chứng từ|^gtin/i;

  /** Không có quy tắc riêng: tìm thông số cùng tên rồi chọn lựa chọn trùng giá trị */
  function genericPick(job, label, opts) {
    const l = norm(label);
    const s = job.specs.find((x) => {
      const n = norm(x.name);
      return n.length >= 3 && (n === l || n.includes(l) || l.includes(n));
    });
    if (!s) return null;
    const v = norm(s.value);
    return opts.find((o) => norm(o) === v) || opts.find((o) => o.length >= 3 && new RegExp(`\\b${escRe(norm(o))}\\b`).test(v));
  }

  const attrLabel = (row) =>
    (row.querySelector('.edit-row')?.firstElementChild?.innerText || '')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^\*\s*/, '')
      .replace(/\s*\d+\/\d+$/, '');

  async function openOptions(selector) {
    selector.scrollIntoView({ block: 'center' });
    (selector.querySelector('.eds-selector__inner') || selector).click();
    const menu = await waitFor(() => [...document.querySelectorAll('.eds-dropdown-menu')].filter(visible).pop(), 3000, 150);
    if (!menu) return null;
    await sleep(250);
    return menu;
  }
  const closeMenu = async () => {
    document.body.click();
    await sleep(250);
  };

  async function fillAttributes(job) {
    const box = field('brandAndAttributes');
    if (!box) return log('Không thấy phần Thông tin chi tiết', 'warn');
    const more = [...box.querySelectorAll('*')].find((e) => e.children.length === 0 && /hiển thị đầy đủ/i.test(e.textContent));
    if (more) {
      more.click();
      await sleep(600);
    }
    const corpus = [job.name, job.description, ...job.specs.map((s) => `${s.name}: ${s.value}`)].join('\n');
    const filled = [];
    const missed = [];

    for (const row of [...box.querySelectorAll('.attribute-select-item')]) {
      const label = attrLabel(row);
      const l = norm(label);
      if (!label || l === 'thương hiệu' || SKIP.test(l)) continue;
      const rule = RULES.find((r) => r.label.test(l));
      const selector = row.querySelector('.eds-selector.single-selector, .eds-selector.multiple-scroll-selector');
      const textInput = row.querySelector('input[type=text]');

      try {
        if (selector) {
          const current = selector.innerText.replace(/\s+/g, ' ').trim();
          if (!PLACEHOLDER.test(current)) {
            filled.push(`${label}: ${current} (có sẵn)`);
            continue;
          }
          const multi = /multiple/.test(selector.className);
          const menu = await openOptions(selector);
          if (!menu) {
            missed.push(label);
            continue;
          }
          const optEls = [...menu.querySelectorAll('.eds-option')].filter(visible);
          const opts = optEls.map((o) => o.innerText.trim());
          let want = rule?.pick ? rule.pick(job, opts, corpus) : genericPick(job, label, opts);
          want = (Array.isArray(want) ? want : want ? [want] : []).slice(0, multi ? 5 : 1);
          for (const w of want) {
            optEls.find((o) => o.innerText.trim() === w)?.click();
            await sleep(250);
          }
          if (multi || !want.length) await closeMenu();
          if (want.length) filled.push(`${label}: ${want.join(', ')}`);
          else missed.push(label);
        } else if (textInput && rule?.text) {
          if (textInput.value) continue;
          const v = rule.text(job);
          if (v) {
            setValue(textInput, v);
            filled.push(`${label}: ${v}`);
          } else missed.push(label);
        } else if (textInput && !textInput.value) {
          missed.push(label);
        }
      } catch (e) {
        missed.push(`${label} (${e.message})`);
        await closeMenu();
      }
    }
    for (const f of filled) log(f, 'ok');
    if (missed.length) log(`Chưa điền (tự chọn nếu cần): ${missed.join(', ')}`, 'warn');
  }

  /* ─── Phân loại hàng (model): mỗi phân loại có ảnh, giá, kho, SKU ─── */

  async function fillVariations(job) {
    const models = job.models?.length ? job.models : [{ name: (job.sku || 'Mặc định').slice(0, 20), price: job.price, stock: job.stock, sku: job.sku, image_index: 0 }];

    // Xoá nhóm phân loại Shopee tự thêm (lấy từ "sản phẩm tiêu chuẩn", thường không đúng)
    const groups = () => document.querySelectorAll('.product-tier-variation').length;
    let removed = 0;
    for (let i = 0; i < 3 && groups() > 0; i++) {
      const before = groups();
      const del = document.querySelector('.product-tier-variation .variation-delete-btn');
      if (!del) break;
      del.click();
      // Chờ nhóm biến mất hẳn rồi mới xoá tiếp (tránh bấm 2 lần vào cùng một nút)
      if (await waitFor(() => groups() < before, 3000, 150)) removed++;
      await sleep(300);
    }
    if (removed) log(`Đã xoá ${removed} nhóm phân loại Shopee tự thêm`, 'warn');

    const add = await waitFor(() => buttonByText('Thêm nhóm phân loại'), 5000);
    if (!add) {
      log('Không thấy nút "Thêm nhóm phân loại" — điền giá/kho thường', 'warn');
      return fillPriceStock(job);
    }
    add.scrollIntoView({ block: 'center' });
    add.click();
    const tv = await waitFor(() => field('tierVariation_0'), 5000);
    if (!tv) throw new Error('Không tạo được nhóm phân loại');

    const groupInput = [...tv.querySelectorAll('input')].find((i) => /type or select/i.test(i.placeholder));
    if (groupInput) {
      setValue(groupInput, 'Model');
      await sleep(300);
      await closeMenu();
    }

    for (let i = 0; i < models.length; i++) {
      const input = await waitFor(
        () => [...tv.querySelectorAll('input')].find((x) => visible(x) && /^(nhập|e\.g\.)/i.test(x.placeholder) && !x.value),
        4000,
      );
      if (!input) {
        log(`Không thêm được phân loại "${models[i].name}"`, 'warn');
        break;
      }
      setValue(input, models[i].name);
      await sleep(500);
      await closeMenu();
    }

    const rowsReady = await waitFor(
      () => document.querySelectorAll('[data-product-edit-field-unique-id^="priceModel_"]').length >= models.length,
      8000,
    );
    if (!rowsReady) log('Bảng phân loại chưa đủ dòng — kiểm tra lại', 'warn');

    const inputsOf = (prefix, tag = 'input') =>
      [...document.querySelectorAll(`[data-product-edit-field-unique-id^="${prefix}"]`)].map((f) => f.querySelector(tag)).filter(Boolean);
    const prices = inputsOf('priceModel_');
    const stocks = inputsOf('stockModel_');
    const skus = inputsOf('skuModel_', 'textarea, input');
    models.forEach((m, i) => {
      if (prices[i] && m.price > 0) setValue(prices[i], Math.round(m.price));
      if (stocks[i] && m.stock !== null && m.stock !== undefined) setValue(stocks[i], m.stock);
      if (skus[i] && m.sku) setValue(skus[i], m.sku);
    });
    log(`Phân loại: ${models.map((m) => `${m.name} — ${Math.round(m.price || 0).toLocaleString('vi-VN')}đ × ${m.stock ?? 0}`).join('; ')}`, 'ok');

    // Ảnh phân loại = ảnh sản phẩm (tải lần lượt)
    for (let i = 0; i < models.length; i++) {
      const src = job.images?.[models[i].image_index ?? 0] ?? job.images?.[0];
      if (!src) break;
      const inputs = [...document.querySelectorAll('.variation-model-table-fixed-left input[type=file]')];
      const fi = inputs[i];
      if (!fi) {
        log(`Không thấy ô ảnh cho phân loại ${i + 1}`, 'warn');
        continue;
      }
      const cell = fi.closest('.table-cell-wrapper') || fi.parentElement;
      const dt = new DataTransfer();
      dt.items.add(await toSquareJpeg(src, 100 + i));
      fi.files = dt.files;
      fi.dispatchEvent(new Event('change', { bubbles: true }));
      const ok = await waitFor(() => [...cell.querySelectorAll('img')].some((im) => /^https:/.test(im.src)), 60000, 400);
      log(ok ? `Ảnh phân loại ${models[i].name}` : `Ảnh phân loại ${models[i].name} tải quá lâu`, ok ? 'ok' : 'warn');
    }
  }

  /* ─── Quy trình ─── */

  async function step1(job) {
    log('Bước 1: ảnh + tên');
    await uploadImages(job);
    fillField('name', job.name, 'Tên');
    const next = await waitFor(() => {
      const b = buttonByText('Tiếp theo');
      return b && !isDisabled(b) ? b : null;
    }, 60000);
    if (!next) throw new Error('Nút "Tiếp theo" chưa bật (ảnh hoặc tên chưa hợp lệ)');
    next.click();
    log('Đã bấm "Tiếp theo"', 'ok');
  }

  async function step2(job, uploaded) {
    const ok = await waitFor(() => field('price') || field('variation'), 45000);
    if (!ok) throw new Error('Không thấy form chi tiết (bước 2)');
    await sleep(800);
    log('Bước 2: thông tin chi tiết');

    if (!uploaded) {
      const hasImages = Number(field('images')?.innerText.match(/\((\d+)\/\d+\)/)?.[1] ?? 0) > 0;
      if (!hasImages) await uploadImages(job);
      fillField('name', job.name, 'Tên');
    }
    const cat = field('category')?.innerText.replace(/\s+/g, ' ').trim();
    if (cat) log(`Ngành hàng (Shopee gợi ý): ${cat} — kiểm tra lại`, 'info');

    if (job.description) fillDescription(job.description);
    await selectBrand(job.brand);
    log('Thông tin chi tiết (theo thông số kỹ thuật):');
    await fillAttributes(job);
    log('Thông tin bán hàng:');
    await fillVariations(job);
    fillField('weight', job.weight_g, 'Cân nặng (g)');
    fillField('dimension.length', job.length, 'Dài (cm)');
    fillField('dimension.width', job.width, 'Rộng (cm)');
    fillField('dimension.height', job.height, 'Cao (cm)');
    fillField('parentSku', job.sku, 'SKU');
    if (!(job.price > 0)) log('Giá đang 0đ — nhập giá bán', 'warn');

    await sleep(800);
    const errs = [...document.querySelectorAll('.eds-form-item__extra, [class*=error-msg], [class*=error-tip]')]
      .filter(visible)
      .map((e) => e.innerText.trim())
      .filter(Boolean);
    for (const e of [...new Set(errs)].slice(0, 6)) log(`Shopee báo: ${e}`, 'warn');
    log('Xong. Kiểm tra ngành hàng, thuộc tính, vận chuyển rồi tự bấm "Lưu & Ẩn" hoặc "Lưu & Hiển thị".', 'ok');
  }

  let running = false;
  async function run(force = false) {
    if (running) return;
    if (location.pathname !== NEW_PATH) {
      if (force) alert('Hãy mở trang Thêm sản phẩm mới trên Kênh Người Bán trước.');
      return;
    }
    const { job } = (await chrome.runtime.sendMessage({ type: 'GET_JOB', force })) || {};
    if (!job) {
      if (force) {
        clearLog();
        log('Chưa có sản phẩm nào được gửi từ WebShop', 'warn');
      }
      return;
    }
    running = true;
    clearLog();
    log(`Sản phẩm: ${job.sku || job.name}`);
    for (const w of job.warnings || []) log(w, 'warn');
    try {
      // Bước 1 chỉ có ảnh + tên; bước 2 luôn có phần "Phân loại hàng"
      const onStep1 = !!field('name') && !field('variation') && !field('price');
      if (onStep1) await step1(job);
      await step2(job, onStep1);
      await chrome.runtime.sendMessage({ type: 'JOB_DONE' });
    } catch (e) {
      log(e.message || String(e), 'err');
    } finally {
      running = false;
    }
  }

  // Popup yêu cầu điền lại
  chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
    if (msg?.type === 'FILL_NOW') {
      run(true);
      sendResponse({ ok: true });
    }
  });

  // Kênh Người Bán là SPA: theo dõi đổi URL
  let lastPath = '';
  setInterval(() => {
    if (location.pathname === lastPath) return;
    lastPath = location.pathname;
    if (lastPath === NEW_PATH) waitFor(() => field('name'), 30000).then((ok) => ok && run(false));
  }, 1000);
})();
