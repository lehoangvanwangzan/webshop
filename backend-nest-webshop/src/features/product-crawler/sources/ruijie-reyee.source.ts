import * as cheerio from 'cheerio';
import type { CrawlerSource, CrawlListItem, CrawledProduct } from './crawler-source';

const HOST = 'reyee.ruijie.com';
const LOCALE_PATH = '/vi-vn/products/';
const SITEMAP_URL = `https://${HOST}/vi-vn/products_sitemap.xml`;

const MAX_SPECS = 100;
const MAX_SPEC_NAME = 150;
const MAX_SPEC_VALUE = 1000;
const MAX_SHORT_DESC = 500;

const humanize = (slug: string) =>
  slug
    .split('-')
    .map((w) => (w.length <= 3 && /\d|^(ap|l\d|eg|nbr|est|onu)$/i.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');

/** Gộp khoảng trắng, giữ xuống dòng có chủ đích */
export const clean = (s: string) =>
  s
    .replace(/ /g, ' ')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Lấy text của một phần tử, đổi <br> thành xuống dòng và bỏ ký hiệu đầu dòng "●" */
export function textWithBreaks($: cheerio.CheerioAPI, el: Parameters<cheerio.CheerioAPI>[0]): string {
  const html = $(el).html() ?? '';
  const text = cheerio.load(`<div>${html.replace(/<br\s*\/?>/gi, '\n')}</div>`)('div').text();
  return clean(text.replace(/^\s*[●•]\s*/gm, ''));
}

/** Cắt một object JSON bắt đầu tại `start` (dấu "{"), đếm ngoặc và bỏ qua ngoặc trong chuỗi */
export function extractJsonObject(text: string, start: number): string | null {
  if (start < 0 || text[start] !== '{') return null;
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (ch === '\\') i++;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) return text.slice(start, i + 1);
  }
  return null;
}

export class RuijieReyeeSource implements CrawlerSource {
  readonly code = 'ruijie-reyee';
  readonly name = 'Ruijie Reyee';
  readonly brandName = 'Ruijie';
  readonly homeUrl = `https://${HOST}/vi-vn/`;

  isProductUrl(url: string): boolean {
    try {
      const u = new URL(url);
      return u.protocol === 'https:' && u.hostname === HOST && u.pathname.startsWith(LOCALE_PATH);
    } catch {
      return false;
    }
  }

  isImageUrl(url: string): boolean {
    try {
      const u = new URL(url);
      return u.protocol === 'https:' && (u.hostname === 'ruijie.com' || u.hostname.endsWith('.ruijie.com'));
    } catch {
      return false;
    }
  }

  async listProducts(fetchText: (url: string) => Promise<string>): Promise<CrawlListItem[]> {
    const xml = await fetchText(SITEMAP_URL);
    const $ = cheerio.load(xml, { xml: true });
    const seen = new Set<string>();
    const items: CrawlListItem[] = [];

    $('url > loc').each((_, el) => {
      const url = $(el).text().trim();
      if (!this.isProductUrl(url) || seen.has(url)) return;
      // products/<nhóm>/<nhóm con>/<model>/ — bỏ qua trang tổng quan nhóm
      const parts = new URL(url).pathname.slice(LOCALE_PATH.length).split('/').filter(Boolean);
      if (parts.length < 3) return;
      seen.add(url);
      const groupParts = parts.slice(0, -1);
      items.push({
        url,
        group: groupParts.join('/'),
        group_label: groupParts.map(humanize).join(' / '),
        model_hint: parts[parts.length - 1].toUpperCase(),
      });
    });

    return items.sort((a, b) => a.group.localeCompare(b.group) || a.model_hint.localeCompare(b.model_hint));
  }

  parseProduct(html: string, url: string): CrawledProduct {
    const $ = cheerio.load(html);
    const info = $('.n-detail-info').first();

    const model =
      html.match(/MODEL_NAME\s*=\s*['"]([^'"]+)['"]/)?.[1]?.trim() ||
      $('#previewSwiper img').first().attr('alt')?.replace(/\s*-\s*\d+$/, '').trim() ||
      '';

    const name =
      clean(info.find('h1').first().text()) ||
      clean($('title').text().replace(/\s*-\s*Ruijie Reyee\s*$/i, '')) ||
      model;

    // Trang hãng hay lồng <p><p>…</p></p> → lấy đoạn <p> đầu tiên có chữ
    const short_description = (
      info
        .find('p')
        .toArray()
        .map((p) => clean($(p).text()))
        .find(Boolean) ?? ''
    ).slice(0, MAX_SHORT_DESC);

    // Ảnh: ưu tiên bộ ảnh xem trước của sản phẩm
    const image_urls: string[] = [];
    $('#previewSwiper img').each((_, el) => {
      const src = $(el).attr('src')?.trim();
      if (!src) return;
      const abs = new URL(src, url).toString();
      if (this.isImageUrl(abs) && !image_urls.includes(abs)) image_urls.push(abs);
    });

    if (!model) {
      throw new Error('Không tìm thấy mã model trên trang — có thể trang đã đổi giao diện hoặc không phải trang sản phẩm');
    }

    const tableSpecs = this.parseSpecs($);
    const description = this.parseDescription($, url);

    return {
      source_url: url,
      model,
      name,
      short_description,
      description: description.html,
      description_images: description.images,
      specs: tableSpecs.length > 0 ? tableSpecs : this.parseEmbeddedSpecs(html),
      image_urls,
      group: this.groupOf(url),
    };
  }

  private groupOf(url: string): string {
    try {
      const parts = new URL(url).pathname.slice(LOCALE_PATH.length).split('/').filter(Boolean);
      return parts.slice(0, -1).join('/');
    } catch {
      return '';
    }
  }

  /** Thông số: #keySpecification → nhóm (.description) → dòng (.detail: nhãn + giá trị) */
  private parseSpecs($: cheerio.CheerioAPI): { name: string; value: string }[] {
    const specs: { name: string; value: string }[] = [];
    const used = new Set<string>();

    $('#keySpecification .description--p--m').each((_, group) => {
      const subtitle = clean($(group).children('.content-subtitle--p--m').first().text());
      $(group)
        .find('.detail--p--m')
        .each((__, row) => {
          if (specs.length >= MAX_SPECS) return;
          const label = clean($(row).find('.t-left--p--m').first().text());
          const values = $(row)
            .find('.t-rigth--p--m li, .t-right--p--m li')
            .toArray()
            .map((li) => textWithBreaks($, li))
            .filter(Boolean);
          if (!label || values.length === 0) return;

          let specName = label;
          if (used.has(specName.toLowerCase()) && subtitle && subtitle !== label) {
            specName = `${subtitle} - ${label}`;
          }
          if (used.has(specName.toLowerCase())) return;
          used.add(specName.toLowerCase());

          specs.push({
            name: specName.slice(0, MAX_SPEC_NAME),
            value: values.join('\n').slice(0, MAX_SPEC_VALUE),
          });
        });
    });

    return specs;
  }

  /**
   * Một số dòng (VD e-Lighten) không có bảng thông số trong HTML — trang dựng bằng JS
   * từ biến `var data = {"parameters":[{name,value}]}` nhúng trong trang.
   */
  private parseEmbeddedSpecs(html: string): { name: string; value: string }[] {
    const marker = html.search(/var\s+data\s*=\s*\{\s*"parameters"/);
    if (marker < 0) return [];
    const json = extractJsonObject(html, html.indexOf('{', marker));
    if (!json) return [];
    try {
      const parsed = JSON.parse(json) as { parameters?: { name?: unknown; value?: unknown }[] };
      const used = new Set<string>();
      const specs: { name: string; value: string }[] = [];
      for (const p of parsed.parameters ?? []) {
        if (specs.length >= MAX_SPECS) break;
        const name = clean(cheerio.load(`<div>${String(p.name ?? '')}</div>`)('div').text());
        const $v = cheerio.load(`<div>${String(p.value ?? '')}</div>`);
        const value = textWithBreaks($v, $v('div').get(0)!);
        if (!name || !value || used.has(name.toLowerCase())) continue;
        used.add(name.toLowerCase());
        specs.push({ name: name.slice(0, MAX_SPEC_NAME), value: value.slice(0, MAX_SPEC_VALUE) });
      }
      return specs;
    } catch {
      return [];
    }
  }

  /**
   * Mô tả = phần "Tính năng" của trang hãng, giữ đúng thứ tự: tiêu đề, đoạn văn, danh sách, ảnh, video.
   * Không chép HTML gốc (phụ thuộc CSS/JS của hãng) mà dựng lại HTML sạch từ các khối nội dung.
   */
  private parseDescription($: cheerio.CheerioAPI, pageUrl: string): { html: string; images: string[] } {
    const section = $('.n-detail-item')
      .filter((_, el) => /tính năng|features?/i.test($(el).children('.n-detail-item-title').text()))
      .first()
      .find('.n-detail-page-content')
      .first();
    if (section.length === 0) return { html: '', images: [] };

    const blocks = collectDescriptionBlocks($, section, (src) => {
      try {
        return new URL(src.trim(), pageUrl).toString();
      } catch {
        return null;
      }
    });

    return renderDescriptionBlocks(blocks, (u) => this.isImageUrl(u));
  }
}

/* ─── Dựng khối nội dung mô tả từ DOM của trang hãng ─── */

/** Dựng HTML sạch từ các khối mô tả; chỉ giữ ảnh/video thuộc máy chủ của hãng (`isAllowed`) */
export function renderDescriptionBlocks(
  blocks: DescBlock[],
  isAllowed: (url: string) => boolean,
): { html: string; images: string[] } {
  const images: string[] = [];
  const html = blocks
    .map((b) => {
      switch (b.type) {
        case 'heading':
          return `<h${b.level}>${escapeHtml(b.text)}</h${b.level}>`;
        case 'text':
          return `<p>${b.text.split('\n').map(escapeHtml).join('<br>')}</p>`;
        case 'list':
          return `<ul>${b.items.map((i) => `<li>${escapeHtml(i)}</li>`).join('')}</ul>`;
        case 'image':
          if (!isAllowed(b.src)) return '';
          images.push(b.src);
          return `<p><img src="${escapeHtml(b.src)}" alt="${escapeHtml(b.alt)}" loading="lazy"></p>`;
        case 'video':
          if (!isAllowed(b.src)) return '';
          if (b.poster && isAllowed(b.poster)) images.push(b.poster);
          return (
            `<p><video src="${escapeHtml(b.src)}"` +
            (b.poster && isAllowed(b.poster) ? ` poster="${escapeHtml(b.poster)}"` : '') +
            ' controls muted loop playsinline preload="metadata"></video></p>'
          );
      }
    })
    .filter(Boolean)
    .join('\n');

  return { html, images: [...new Set(images)] };
}

export type DescBlock =
  | { type: 'heading'; level: 2 | 3; text: string }
  | { type: 'text'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'image'; src: string; alt: string }
  | { type: 'video'; src: string; poster: string | null };

const MAX_DESC_BLOCKS = 400;
const MAX_DESC_IMAGES = 40;
const SKIP_TAGS = new Set(['script', 'style', 'link', 'noscript', 'svg', 'iframe', 'button', 'input', 'form', 'meta', 'canvas']);
/** Thẻ "nội tuyến": phần tử chỉ chứa các thẻ này được coi là một đoạn chữ */
const INLINE_TAGS = new Set(['br', 'span', 'b', 'strong', 'i', 'em', 'u', 'sup', 'sub', 'a', 'font', 'small', 'label', 'mark']);
/** Bản sao dành cho điện thoại (trang hãng hiển thị bằng CSS), nút điều hướng slider… */
const SKIP_CLASSES = new Set([
  'show-mobile', 'mobile-show', 'mobile-only', 'show-phone', 'phone-show', 'phone_show', 'm-show',
  'hidden-pc', 'pc-hide', 'hide-pc', 'visible-xs', 'swiper-button-next', 'swiper-button-prev', 'swiper-pagination',
]);
const hasSkipClass = (cls: string | undefined) =>
  !!cls && cls.split(/\s+/).some((c) => SKIP_CLASSES.has(c.toLowerCase()));
/** Ảnh đệm trong suốt dùng để giữ khung (VD blank_01.webp) */
const isSpacerImage = (src: string) => /(^|\/)blank[_-]?\d*\.(png|gif|webp|jpe?g)(\?|$)/i.test(src);
/** So trùng chữ không tính khoảng trắng/xuống dòng (bản PC và mobile thường ngắt dòng khác nhau) */
const textKey = (s: string) => s.replace(/\s+/g, '').toLowerCase();

export function collectDescriptionBlocks(
  $: cheerio.CheerioAPI,
  root: cheerio.Cheerio<any>,
  resolveUrl: (src: string) => string | null,
): DescBlock[] {
  const blocks: DescBlock[] = [];
  const seenText = new Set<string>();
  const seenMedia = new Set<string>();
  let imageCount = 0;

  /** true nếu chữ chưa xuất hiện (và đánh dấu đã thấy) */
  const firstSeen = (text: string) => {
    const key = textKey(text);
    if (!key || seenText.has(key)) return false;
    seenText.add(key);
    return true;
  };
  const pushText = (text: string) => {
    if (text && firstSeen(text)) blocks.push({ type: 'text', text });
  };

  const walk = (el: any) => {
    if (blocks.length >= MAX_DESC_BLOCKS || el.type !== 'tag') return;
    const tag = el.tagName.toLowerCase();
    const $el = $(el);
    if (SKIP_TAGS.has(tag) || hasSkipClass($el.attr('class'))) return;

    if (/^h[1-6]$/.test(tag)) {
      const text = textWithBreaks($, el).replace(/\n/g, ' ');
      if (text && firstSeen(text)) {
        blocks.push({ type: 'heading', level: tag === 'h1' || tag === 'h2' ? 2 : 3, text });
      }
      return;
    }

    if (tag === 'img') {
      // Ảnh dạng "bật/tắt" (icon thường + icon hover): chỉ lấy ảnh đang hiển thị
      const siblings = $el.siblings('img');
      if (siblings.filter('.on, .active').length > 0 && !$el.is('.on, .active')) return;
      const src = resolveUrl($el.attr('src') ?? $el.attr('data-src') ?? '');
      if (!src || isSpacerImage(src) || seenMedia.has(src) || imageCount >= MAX_DESC_IMAGES) return;
      seenMedia.add(src);
      imageCount++;
      blocks.push({ type: 'image', src, alt: clean($el.attr('alt') ?? '') });
      return;
    }

    if (tag === 'video') {
      const src = resolveUrl($el.attr('src') ?? $el.find('source').first().attr('src') ?? '');
      if (!src || seenMedia.has(src)) return;
      seenMedia.add(src);
      const poster = $el.attr('poster') ? resolveUrl($el.attr('poster')!) : null;
      blocks.push({ type: 'video', src, poster });
      return;
    }

    if (tag === 'ul' || tag === 'ol') {
      const lis = $el.children('li').toArray();
      const plain = lis.every((li) => $(li).find('img, video, h1, h2, h3, h4, ul, ol').length === 0);
      if (plain && lis.length > 0) {
        const items = lis.map((li) => textWithBreaks($, li).replace(/\n/g, ' ')).filter(Boolean);
        if (items.length > 0 && firstSeen(items.join('|'))) blocks.push({ type: 'list', items });
        return;
      }
    }

    const childTags = $el.children().toArray();
    const isTextLeaf = childTags.every((c) => INLINE_TAGS.has((c as any).tagName?.toLowerCase()));
    if (isTextLeaf) {
      pushText(textWithBreaks($, el));
      return;
    }

    // Khối hỗn hợp: chữ nằm trực tiếp trong thẻ cha (không bọc thẻ con) cũng phải giữ
    for (const node of $el.contents().toArray()) {
      if (node.type === 'text') pushText(clean((node as any).data ?? ''));
      else walk(node);
    }
  };

  root.children().each((_, el) => walk(el));
  return blocks;
}
