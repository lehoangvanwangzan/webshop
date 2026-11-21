/**
 * Đọc dữ liệu từ HTML của viettuans.vn (không có JSON-LD Product nên đọc trực tiếp DOM).
 * Chạy trong trang của extension (có DOMParser).
 */

export const ORIGIN = 'https://viettuans.vn';

/** Đường dẫn robots.txt cấm — không bao giờ truy cập */
const DISALLOWED = ['/application/', '/admin', '/system/', '/user/', '/cart', '/checkout/', '/thank-you/', '/auth/', '/search?'];

export function isAllowedUrl(url) {
  try {
    const u = new URL(url);
    if (u.origin !== ORIGIN) return false;
    const path = u.pathname + u.search;
    return !DISALLOWED.some((p) => path.startsWith(p));
  } catch {
    return false;
  }
}

/** Bỏ query/hash, bỏ dấu "/" cuối để làm khoá duy nhất cho sản phẩm */
export function normalizeUrl(url) {
  const u = new URL(url, ORIGIN);
  u.hash = '';
  u.search = '';
  return u.href.replace(/\/$/, '');
}

const text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');

/** Như text() nhưng giữ xuống dòng ở <br>, đoạn văn, gạch đầu dòng */
function blockText(el) {
  if (!el) return '';
  const clone = el.cloneNode(true);
  clone.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
  clone.querySelectorAll('p, li, div, tr, h1, h2, h3, h4, h5, h6').forEach((b) => b.append('\n'));
  clone.querySelectorAll('li').forEach((li) => li.prepend('- '));
  return clone.textContent
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

/** "24.799.000₫" → 24799000; "Liên hệ" → null */
export function parsePrice(raw) {
  if (!raw) return null;
  const digits = String(raw).replace(/[^\d]/g, '');
  const n = Number(digits);
  return digits && n > 0 ? n : null;
}

/** Giữ thẻ & thuộc tính cơ bản, bỏ script/style/class/style inline, đổi link tương đối thành tuyệt đối */
export function cleanHtml(root) {
  if (!root) return '';
  const clone = root.cloneNode(true);
  clone.querySelectorAll('script, style, noscript, iframe, form, button, input, svg').forEach((el) => el.remove());
  const KEEP = new Set(['href', 'src', 'alt', 'title', 'colspan', 'rowspan']);
  clone.querySelectorAll('*').forEach((el) => {
    const lazy = el.getAttribute('data-src') || el.getAttribute('data-lazy-src');
    if (lazy) el.setAttribute('src', lazy);
    [...el.attributes].forEach((a) => {
      if (!KEEP.has(a.name)) el.removeAttribute(a.name);
    });
    for (const attr of ['href', 'src']) {
      const v = el.getAttribute(attr);
      if (v && !/^(https?:|mailto:|tel:|data:)/i.test(v)) {
        try {
          el.setAttribute(attr, new URL(v, ORIGIN).href);
        } catch {
          el.removeAttribute(attr);
        }
      }
    }
  });
  return clone.innerHTML.replace(/\n{3,}/g, '\n\n').trim();
}

const parseDoc = (html) => new DOMParser().parseFromString(html, 'text/html');

/** Trang sản phẩm có schema Product + tiêu đề h1[itemprop=name] */
export function detectPageType(html) {
  const doc = parseDoc(html);
  if (doc.querySelector('[itemtype*="schema.org/Product"] h1[itemprop="name"], h1[itemprop="name"]')) return 'product';
  if (doc.querySelector('.mod-products .item')) return 'category';
  return 'unknown';
}

export function parseProduct(html, url) {
  const doc = parseDoc(html);
  const name = text(doc.querySelector('h1[itemprop="name"]'));
  if (!name) throw new Error('Không tìm thấy tên sản phẩm — có thể không phải trang sản phẩm');

  // Dòng "SKU: xxx | Tình trạng: Sẵn hàng | Hãng: MikroTik"
  const infoLine = doc.querySelector('.rating-star2');
  const skuFromLine = infoLine ? (infoLine.textContent.match(/SKU\s*:\s*([^|]+)/) || [])[1] : '';
  const sku = text(doc.querySelector('[itemprop="sku"]')) || (skuFromLine || '').trim();
  const stockLabel = infoLine ? infoLine.querySelector('label') : null;
  const brandLink = infoLine ? infoLine.querySelector('a[href*="/thuong-hieu/"]') : null;

  // Giá: hiển thị (.price-new / .price-old) — dự phòng bằng itemprop=price (0 = Liên hệ)
  const priceBox = doc.querySelector('.price-big');
  const priceNewText = text(priceBox?.querySelector('.price-new'));
  const priceOldText = text(priceBox?.querySelector('.price-old'));
  const priceCallText = text(priceBox?.querySelector('.price-call'));
  const itempropPrice = doc.querySelector('[itemprop="offers"] [itemprop="price"]')?.getAttribute('content');
  const price = parsePrice(priceNewText) ?? parsePrice(itempropPrice);
  const oldPrice = parsePrice(priceOldText);
  const note = text(priceBox?.querySelector('em'));
  const warranty = (note.match(/Bảo hành\s*([^-–|]+)/i) || [])[1]?.trim() || null;

  // Danh mục từ breadcrumb (bỏ "Trang chủ" và chính sản phẩm)
  const crumbs = [...doc.querySelectorAll('.breadcrumb [property="itemListElement"] a[property="item"]')]
    .map((a) => ({ name: text(a.querySelector('[property="name"]') || a), url: a.href ? new URL(a.getAttribute('href'), ORIGIN).href : '' }))
    .filter((c) => c.url && normalizeUrl(c.url) !== normalizeUrl(ORIGIN));

  // Ảnh: ảnh đại diện og:image + ảnh trong gallery (onclick="set_image('...')")
  const images = [];
  const pushImg = (src) => {
    if (!src) return;
    const abs = new URL(src, ORIGIN).href;
    if (!images.includes(abs) && !/item-thongso/.test(abs)) images.push(abs);
  };
  pushImg(doc.querySelector('meta[property="og:image"]')?.getAttribute('content'));
  doc.querySelectorAll('[onclick*="set_image"]').forEach((el) => {
    const m = el.getAttribute('onclick').match(/set_image\(\s*['"]([^'"]+)['"]/);
    if (m) pushImg(m[1]);
  });

  // Thông số kỹ thuật: bảng 2 cột, bỏ dòng tiêu đề
  const specs = [];
  const specTable = doc.querySelector('#thongsokythuat table') || doc.querySelector('.product_sidebar table');
  specTable?.querySelectorAll('tr').forEach((tr) => {
    // Ô có nhiều dòng (<br>) → nối bằng "; " để không dính chữ
    const cells = [...tr.querySelectorAll('td, th')].map((c) => blockText(c).replace(/\n/g, '; '));
    if (cells.length < 2 || (!cells[0] && !cells[1])) return;
    if (/^thuộc tính$/i.test(cells[0]) && /thông số/i.test(cells[1])) return;
    specs.push({ name: cells[0], value: cells.slice(1).join(' ') });
  });

  const ratingText = text(doc.querySelector('.rating-star a[href="#ProductRating"]'));
  const viewsText = text(doc.querySelector('.rating-star .sold'));
  const shortDesc = doc.querySelector('.product-desc');
  const description = doc.querySelector('.product_content .entry-content') || doc.querySelector('.entry-content');
  // Bỏ dòng tiêu đề "Mô tả sản phẩm" có sẵn trong nội dung
  description?.querySelectorAll('div, h2, h3').forEach((el) => {
    if (!el.children.length && /^mô tả sản phẩm$/i.test(text(el))) el.remove();
  });

  return {
    url: normalizeUrl(url),
    name,
    sku: sku || null,
    brand: text(brandLink) || null,
    brand_url: brandLink ? new URL(brandLink.getAttribute('href'), ORIGIN).href : null,
    category_path: crumbs.map((c) => c.name),
    category_urls: crumbs.map((c) => c.url),
    price,
    old_price: oldPrice && price && oldPrice > price ? oldPrice : null,
    price_text: price ? priceNewText || null : priceCallText || 'Liên hệ',
    in_stock: stockLabel ? stockLabel.classList.contains('green') : null,
    stock_text: text(stockLabel) || null,
    warranty,
    rating_count: parsePrice(ratingText),
    views: parsePrice(viewsText),
    short_description: blockText(shortDesc) || null,
    short_description_html: cleanHtml(shortDesc) || null,
    description_html: cleanHtml(description) || null,
    specs,
    images,
    meta_description: doc.querySelector('meta[name="description"]')?.getAttribute('content') || null,
    scraped_at: new Date().toISOString(),
  };
}

/** Trang danh mục: link sản phẩm của trang hiện tại + số trang cuối */
export function parseCategory(html, url) {
  const doc = parseDoc(html);
  const links = [
    ...new Set(
      [...doc.querySelectorAll('.mod-products .item h3.name a, .mod-products .item .img a')]
        .map((a) => a.getAttribute('href'))
        .filter(Boolean)
        .map((href) => normalizeUrl(new URL(href, ORIGIN).href)),
    ),
  ];
  const pages = [...doc.querySelectorAll('#pagination [data-ci-pagination-page]')].map((a) =>
    Number(a.getAttribute('data-ci-pagination-page')),
  );
  return {
    name: text(doc.querySelector('h1')) || null,
    baseUrl: normalizeUrl(url).replace(/\/page\/\d+$/, ''),
    productUrls: links,
    lastPage: Math.max(1, ...pages.filter(Number.isFinite)),
  };
}

/** sitemap-product.xml → danh sách link sản phẩm */
export function parseSitemap(xml) {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  return [...doc.getElementsByTagName('loc')].map((l) => normalizeUrl(l.textContent.trim())).filter(isAllowedUrl);
}
