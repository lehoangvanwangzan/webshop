import { ORIGIN, isAllowedUrl, normalizeUrl, detectPageType, parseProduct, parseCategory, parseSitemap } from './parser.js';
import { db } from './db.js';

/**
 * Điều phối thu thập: lấy danh sách link → tải lần lượt từng trang sản phẩm.
 * Chạy tuần tự, nghỉ giữa các request để không gây tải cho website nguồn.
 * Tiến độ lưu vào IndexedDB sau mỗi sản phẩm → đóng tab vẫn tiếp tục được.
 *
 * Sự kiện (EventTarget):
 * - status  { phase, message }
 * - progress { done, total, ok, fail, current }
 * - product  { product }
 * - finished { ok, fail, stopped }
 */

const MAX_RETRIES = 3;
const RATE_LIMIT_WAIT_MS = 30_000;

class HttpError extends Error {
  constructor(status, url) {
    super(`HTTP ${status}`);
    this.status = status;
    this.url = url;
  }
}

export class Crawler extends EventTarget {
  constructor() {
    super();
    this.running = false;
    this.paused = false;
    this.stopRequested = false;
    this.resumeWaiters = [];
    this.options = { delayMs: 1500, skipExisting: true };
  }

  emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  /* ─── Điều khiển ─── */

  pause() {
    if (this.running) this.paused = true;
  }

  resume() {
    this.paused = false;
    this.resumeWaiters.splice(0).forEach((fn) => fn());
  }

  stop() {
    this.stopRequested = true;
    this.resume();
  }

  /** Nghỉ ms mili-giây; trả về sớm nếu bị dừng */
  async sleep(ms) {
    const end = Date.now() + ms;
    while (Date.now() < end && !this.stopRequested) {
      await new Promise((r) => setTimeout(r, Math.min(250, end - Date.now())));
    }
  }

  async waitIfPaused() {
    while (this.paused && !this.stopRequested) {
      this.emit('status', { phase: 'paused', message: 'Đã tạm dừng' });
      await new Promise((r) => this.resumeWaiters.push(r));
    }
  }

  async fetchText(url) {
    if (!isAllowedUrl(url)) throw new Error('Link không thuộc viettuans.vn hoặc bị robots.txt chặn');
    let lastError;
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        const res = await fetch(url, { credentials: 'omit', cache: 'no-store' });
        if (res.status === 429 || res.status === 503) {
          this.emit('status', { phase: 'waiting', message: `Website yêu cầu chậm lại (HTTP ${res.status}) — chờ ${RATE_LIMIT_WAIT_MS / 1000} giây` });
          await this.sleep(RATE_LIMIT_WAIT_MS * attempt);
          lastError = new HttpError(res.status, url);
          continue;
        }
        if (!res.ok) throw new HttpError(res.status, url);
        return { html: await res.text(), finalUrl: res.url };
      } catch (err) {
        lastError = err;
        // 4xx (trừ 429) không thử lại
        if (err instanceof HttpError && err.status >= 400 && err.status < 500 && err.status !== 429) break;
        if (attempt < MAX_RETRIES) await this.sleep(2000 * attempt);
      }
      if (this.stopRequested) break;
    }
    throw lastError;
  }

  /* ─── Bước 1: lấy danh sách link sản phẩm ─── */

  async collectFromSitemap() {
    this.emit('status', { phase: 'listing', message: 'Đang đọc sitemap sản phẩm...' });
    const { html } = await this.fetchText(`${ORIGIN}/sitemap-product.xml`);
    return parseSitemap(html);
  }

  async collectFromCategory(firstPageHtml, url) {
    const first = parseCategory(firstPageHtml, url);
    const urls = new Set(first.productUrls);
    for (let page = 2; page <= first.lastPage && !this.stopRequested; page++) {
      await this.waitIfPaused();
      this.emit('status', { phase: 'listing', message: `Đang đọc danh mục "${first.name ?? ''}" — trang ${page}/${first.lastPage}` });
      await this.sleep(this.options.delayMs);
      const { html } = await this.fetchText(`${first.baseUrl}/page/${page}`);
      parseCategory(html, url).productUrls.forEach((u) => urls.add(u));
    }
    return { label: `Danh mục: ${first.name ?? url}`, urls: [...urls] };
  }

  /** Link bất kỳ: tự nhận biết trang sản phẩm hay trang danh mục */
  async collectFromUrl(url) {
    this.emit('status', { phase: 'listing', message: 'Đang kiểm tra link...' });
    const { html, finalUrl } = await this.fetchText(normalizeUrl(url));
    const type = detectPageType(html);
    if (type === 'product') return { label: 'Sản phẩm lẻ', urls: [normalizeUrl(finalUrl)] };
    if (type === 'category') return this.collectFromCategory(html, finalUrl);
    throw new Error('Link này không phải trang sản phẩm hay trang danh mục của Việt Tuấn');
  }

  /* ─── Bước 2: thu thập ─── */

  /**
   * source: { type: 'sitemap' } | { type: 'url', url } | { type: 'resume' }
   */
  async run(source) {
    if (this.running) return;
    this.running = true;
    this.paused = false;
    this.stopRequested = false;
    let ok = 0;
    let fail = 0;
    let skipped = 0;
    try {
      let job;
      if (source.type === 'resume') {
        job = await db.getMeta('job');
        if (!job) throw new Error('Không có việc dang dở');
      } else {
        const listed = source.type === 'sitemap'
          ? { label: 'Toàn bộ sản phẩm (sitemap)', urls: await this.collectFromSitemap() }
          : await this.collectFromUrl(source.url);
        // Dừng khi đang đọc danh sách → danh sách chưa đủ, không lưu việc dang dở
        if (this.stopRequested) {
          this.finish({ ok: 0, fail: 0, skipped: 0, stopped: false, cancelled: true });
          return;
        }
        let urls = listed.urls;
        if (this.options.skipExisting) {
          const existing = new Set(await db.allProductUrls());
          urls = urls.filter((u) => !existing.has(u));
          skipped = listed.urls.length - urls.length;
        }
        job = { label: listed.label, urls, cursor: 0, ok: 0, fail: 0, errors: [], createdAt: new Date().toISOString() };
        await db.setMeta('job', job);
      }

      ok = job.ok;
      fail = job.fail;
      const total = job.urls.length;
      for (let i = job.cursor; i < total && !this.stopRequested; i++) {
        await this.waitIfPaused();
        if (this.stopRequested) break;
        const url = job.urls[i];
        this.emit('progress', { done: i, total, ok, fail, current: url });
        this.emit('status', { phase: 'running', message: `Đang thu thập ${i + 1}/${total}` });
        try {
          const { html, finalUrl } = await this.fetchText(url);
          const product = parseProduct(html, finalUrl);
          await db.saveProduct(product);
          ok++;
          this.emit('product', { product });
        } catch (err) {
          fail++;
          job.errors.push({ url, message: err.message, at: new Date().toISOString() });
          if (job.errors.length > 500) job.errors.shift();
        }
        job.cursor = i + 1;
        job.ok = ok;
        job.fail = fail;
        await db.setMeta('job', job);
        this.emit('progress', { done: i + 1, total, ok, fail, current: url });
        if (i + 1 < total) await this.sleep(this.options.delayMs);
      }

      const stopped = this.stopRequested && job.cursor < job.urls.length;
      if (!stopped) await db.deleteMeta('job');
      this.finish({ ok, fail, skipped, stopped, errors: job.errors });
    } catch (err) {
      this.finish({ ok, fail, skipped, stopped: true, error: err.message });
    }
  }

  /** Đặt lại trạng thái trước khi báo kết thúc để giao diện đọc đúng (VD: hiện nút "Tiếp tục") */
  finish(detail) {
    this.running = false;
    this.paused = false;
    this.emit('finished', detail);
  }
}
