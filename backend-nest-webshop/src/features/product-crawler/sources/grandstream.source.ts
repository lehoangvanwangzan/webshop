import * as cheerio from 'cheerio';
import type { CrawlerSource, CrawlListItem, CrawledProduct } from './crawler-source';
import { clean, collectDescriptionBlocks, renderDescriptionBlocks, textWithBreaks } from './ruijie-reyee.source';

const HOST = 'grandstream.com.vn';
/** Danh mục gốc cần cào (WooCommerce, có phân trang /page/N) */
const ROOT_CATEGORY = 'thiet-bi-mang';
const ROOT_LABEL = 'Thiết bị mạng';
const MAX_LIST_PAGES = 30;
const LIST_CONCURRENCY = 3;

const MAX_SPECS = 100;
const MAX_SPEC_NAME = 150;
const MAX_SPEC_VALUE = 1000;
const MAX_SHORT_DESC = 500;
const MAX_IMAGES = 20;

/** Nhãn thông số không mang thông tin (đã có ở tên sản phẩm) */
const SKIP_SPEC = /^(tên sản phẩm|tên thiết bị)$/i;
/** Nhãn thông số chứa mã model */
const MODEL_SPEC = /^(sku|model|mã sản phẩm|mã model|mã thiết bị)$/i;

/** Tiền tố model của Grandstream — ưu tiên hơn các cụm như "AX3000" trong tên */
const MODEL_PREFIX = /^(GWN|GCC|GXP|GRP|GXV|GSC|GVC|GUV|GDS|GHP|GMD|GAC|HT|UCM|WP|DP|F-[SM]M)\d*/i;

/** Đoán model từ tên, VD "Bộ phát Wi-Fi 7 Âm tường GWN7670WM" → GWN7670WM, "GWN7661E – Bộ Phát Wi-Fi 6 AX3000…" → GWN7661E */
export function modelFromName(name: string): string {
  const tokens = name
    .trim()
    .split(/\s+/)
    .map((t) => t.replace(/[.,;:–]+$/, ''))
    .filter((t) => /\d/.test(t) && /[A-Z]/.test(t) && /^[A-Z0-9][A-Z0-9().+/-]*$/i.test(t));
  return tokens.find((t) => MODEL_PREFIX.test(t)) ?? tokens[tokens.length - 1] ?? '';
}

/** Ảnh WordPress thu nhỏ "abc-250x250.png" → ảnh gốc "abc.png" */
const fullSizeImage = (url: string) => url.replace(/-\d{2,4}x\d{2,4}(\.(?:png|jpe?g|webp|gif))(\?.*)?$/i, '$1$2');

export class GrandstreamSource implements CrawlerSource {
  readonly code = 'grandstream';
  readonly name = 'Grandstream';
  readonly brandName = 'Grandstream';
  readonly homeUrl = `https://${HOST}/${ROOT_CATEGORY}/`;

  /** Trang sản phẩm của site là đường dẫn một cấp: https://grandstream.com.vn/<slug> */
  isProductUrl(url: string): boolean {
    try {
      const u = new URL(url);
      return u.protocol === 'https:' && u.hostname === HOST && /^\/[a-z0-9-]+\/?$/i.test(u.pathname);
    } catch {
      return false;
    }
  }

  isImageUrl(url: string): boolean {
    try {
      const u = new URL(url);
      return u.protocol === 'https:' && u.hostname === HOST && u.pathname.startsWith('/wp-content/uploads/');
    } catch {
      return false;
    }
  }

  private abs(href: string | undefined, base: string): string | null {
    if (!href || href.startsWith('data:')) return null;
    try {
      return new URL(href.trim(), base).toString();
    } catch {
      return null;
    }
  }

  async listProducts(fetchText: (url: string) => Promise<string>): Promise<CrawlListItem[]> {
    const pageUrl = (n: number) => (n === 1 ? this.homeUrl : `https://${HOST}/${ROOT_CATEGORY}/page/${n}/`);

    const first = await fetchText(pageUrl(1));
    const lastPage = Math.min(MAX_LIST_PAGES, this.lastPageOf(first));
    const pages: string[] = [first];

    let next = 2;
    const worker = async () => {
      while (next <= lastPage) {
        const n = next++;
        pages[n - 1] = await fetchText(pageUrl(n));
      }
    };
    await Promise.all(Array.from({ length: Math.min(LIST_CONCURRENCY, Math.max(0, lastPage - 1)) }, worker));

    const seen = new Set<string>();
    const items: CrawlListItem[] = [];
    for (const html of pages) {
      if (!html) continue;
      for (const item of this.parseListPage(html)) {
        if (seen.has(item.url)) continue;
        seen.add(item.url);
        items.push(item);
      }
    }
    return items.sort((a, b) => a.group.localeCompare(b.group) || a.model_hint.localeCompare(b.model_hint));
  }

  /** Số trang lớn nhất trong thanh phân trang của danh mục */
  lastPageOf(html: string): number {
    const $ = cheerio.load(html);
    let max = 1;
    $('.woocommerce-pagination a.page-number, .woocommerce-pagination a.page-numbers').each((_, a) => {
      const m = ($(a).attr('href') ?? '').match(/\/page\/(\d+)/);
      if (m) max = Math.max(max, Number(m[1]));
    });
    return max;
  }

  parseListPage(html: string): CrawlListItem[] {
    const $ = cheerio.load(html);
    const items: CrawlListItem[] = [];
    $('.products .product-small.product, .products li.product').each((_, card) => {
      const $card = $(card);
      const link = $card.find('.box-image a[href], .name a[href], a.woocommerce-LoopProduct-link').first();
      const url = this.abs(link.attr('href'), this.homeUrl);
      if (!url || !this.isProductUrl(url)) return;

      const name = clean($card.find('.name, .woocommerce-loop-product__title').first().text()) || clean(link.attr('aria-label') ?? '');
      const groupSlug =
        ($card.attr('class') ?? '')
          .split(/\s+/)
          .filter((c) => c.startsWith('product_cat-'))
          .map((c) => c.slice('product_cat-'.length))
          .find((c) => c !== ROOT_CATEGORY) ?? ROOT_CATEGORY;
      const groupName = clean($card.find('p.category, .product-cat').first().text());
      const isRoot = groupSlug === ROOT_CATEGORY || !groupName || groupName.toLowerCase() === ROOT_LABEL.toLowerCase();

      const img = $card.find('.box-image img, img').first();
      const thumb = this.abs(img.attr('data-src') ?? img.attr('src'), this.homeUrl);

      items.push({
        url,
        group: isRoot ? ROOT_CATEGORY : groupSlug,
        group_label: isRoot ? ROOT_LABEL : `${ROOT_LABEL} / ${groupName}`,
        model_hint: modelFromName(name) || new URL(url).pathname.replace(/\//g, '').toUpperCase(),
        ...(thumb && this.isImageUrl(thumb) ? { thumbnail: thumb } : {}),
      });
    });
    return items;
  }

  parseProduct(html: string, url: string): CrawledProduct {
    const $ = cheerio.load(html);
    // Ảnh lazy-load: ảnh thật nằm ở data-src, src chỉ là ảnh SVG giữ chỗ
    $('img[data-src]').each((_, el) => {
      $(el).attr('src', $(el).attr('data-src')!);
    });

    const name = clean($('.product-main h1, h1.product-title, h1').first().text());
    if (!name || $('.product_meta, .woocommerce-product-gallery, form.cart, .product-main').length === 0) {
      throw new Error('Không phải trang sản phẩm Grandstream (không thấy tên/ảnh sản phẩm)');
    }

    const short = $('.product-short-description').first();
    const shortItems = short
      .find('li')
      .toArray()
      .map((li) => clean($(li).text()))
      .filter(Boolean);
    const short_description = (shortItems.length ? shortItems.join('; ') : clean(short.text())).slice(0, MAX_SHORT_DESC);

    const image_urls: string[] = [];
    $('.woocommerce-product-gallery__image').each((_, el) => {
      const $el = $(el);
      const src =
        this.abs($el.find('a').first().attr('href'), url) ??
        this.abs($el.find('img').first().attr('data-large_image'), url) ??
        this.abs($el.find('img').first().attr('src'), url);
      const full = src ? fullSizeImage(src) : null;
      if (full && this.isImageUrl(full) && !image_urls.includes(full) && image_urls.length < MAX_IMAGES) image_urls.push(full);
    });
    if (image_urls.length === 0) {
      const og = this.abs($('meta[property="og:image"]').attr('content'), url);
      if (og && this.isImageUrl(og) && !/logo/i.test(og)) image_urls.push(og);
    }

    const content = $('#ftwp-postcontent').first().length
      ? $('#ftwp-postcontent').first()
      : $('.product-page-sections .panel.entry-content, #tab-description').first();
    const specs = this.parseSpecs($, content);

    const model =
      clean($('.product_meta .sku').first().text()) ||
      specs.find((s) => MODEL_SPEC.test(s.name))?.value.split('\n')[0].trim() ||
      modelFromName(name);
    if (!model) throw new Error('Không tìm thấy mã model trên trang');

    const blocks = content.length ? collectDescriptionBlocks($, content, (src) => this.abs(src, url)) : [];
    const description = renderDescriptionBlocks(blocks, (u) => this.isImageUrl(u));

    return {
      source_url: url,
      model,
      name,
      short_description,
      description: description.html,
      description_images: description.images,
      specs: specs.filter((s) => !SKIP_SPEC.test(s.name)),
      image_urls,
      group: this.groupOfProduct($),
    };
  }

  /** Danh mục con đầu tiên: class "product_cat-…" của khối sản phẩm chính, dự phòng là link danh mục trong product_meta */
  private groupOfProduct($: cheerio.CheerioAPI): string {
    const fromClass = ($('div[id^="product-"].product.type-product').first().attr('class') ?? '')
      .split(/\s+/)
      .filter((c) => c.startsWith('product_cat-'))
      .map((c) => c.slice('product_cat-'.length));
    const fromMeta = $('.product_meta .posted_in a')
      .toArray()
      .map((a) => ($(a).attr('href') ?? '').replace(/\/+$/, '').split('/').pop() ?? '');
    return [...fromClass, ...fromMeta].find((slug) => slug && slug !== ROOT_CATEGORY) ?? ROOT_CATEGORY;
  }

  /**
   * Thông số nằm trong bài mô tả, dưới tiêu đề "Thông số kỹ thuật…": các dòng "Nhãn: giá trị"
   * dạng <p> ngắt <br>, danh sách <ul>/<ol>, hoặc bảng.
   */
  private parseSpecs($: cheerio.CheerioAPI, content: cheerio.Cheerio<any>): { name: string; value: string }[] {
    const specs: { name: string; value: string }[] = [];
    const used = new Set<string>();
    const add = (line: string) => {
      const m = line.match(/^\s*[-•●]?\s*([^:：]{1,150}?)\s*[:：]\s*(.+)$/);
      if (!m || specs.length >= MAX_SPECS) return;
      const name = clean(m[1]);
      const value = clean(m[2]);
      if (!name || !value || used.has(name.toLowerCase())) return;
      used.add(name.toLowerCase());
      specs.push({ name: name.slice(0, MAX_SPEC_NAME), value: value.slice(0, MAX_SPEC_VALUE) });
    };

    let inSpecs = false;
    content.children().each((_, el) => {
      const tag = (el as any).tagName?.toLowerCase() ?? '';
      if (/^h[1-6]$/.test(tag)) {
        inSpecs = /thông số|specification/i.test($(el).text());
        return;
      }
      if (!inSpecs) return;
      const $el = $(el);
      if (tag === 'table' || $el.find('table').length) {
        $el.find('tr').each((__, tr) => {
          const cells = $(tr).children('td, th').toArray().map((c) => textWithBreaks($, c));
          if (cells.length >= 2) add(`${cells[0].replace(/[:：]\s*$/, '')}: ${cells.slice(1).join('\n')}`);
        });
      } else if (tag === 'ul' || tag === 'ol') {
        $el.children('li').each((__, li) => add(textWithBreaks($, li).replace(/\n/g, ' ')));
      } else {
        textWithBreaks($, el).split('\n').forEach(add);
      }
    });
    return specs;
  }
}
