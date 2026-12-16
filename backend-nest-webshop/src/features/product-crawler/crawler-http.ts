const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

const PAGE_TIMEOUT_MS = 20_000;
const IMAGE_TIMEOUT_MS = 30_000;
const MAX_PAGE_BYTES = 8 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const IMAGE_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

export class CrawlerHttpError extends Error {}

async function fetchWithTimeout(url: string, timeoutMs: number, accept: string): Promise<Response> {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: accept, 'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8' },
    // Không theo redirect sang host khác: kiểm tra lại URL cuối ở nơi gọi
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
  }).catch((e: Error) => {
    throw new CrawlerHttpError(
      e.name === 'TimeoutError' ? `Hết thời gian chờ khi tải ${url}` : `Không kết nối được tới ${url}: ${e.message}`,
    );
  });
  if (!res.ok) {
    throw new CrawlerHttpError(
      res.status === 404 ? `Trang không tồn tại (404): ${url}` : `Trang hãng trả lỗi HTTP ${res.status}: ${url}`,
    );
  }
  return res;
}

async function readLimited(res: Response, maxBytes: number, url: string): Promise<Buffer> {
  const declared = Number(res.headers.get('content-length') ?? 0);
  if (declared > maxBytes) throw new CrawlerHttpError(`Tệp quá lớn (${declared} byte): ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > maxBytes) throw new CrawlerHttpError(`Tệp quá lớn (${buf.length} byte): ${url}`);
  return buf;
}

/** `allowFinalUrl`: kiểm tra URL sau redirect — chặn bị chuyển hướng ra ngoài trang hãng */
export async function fetchText(url: string, allowFinalUrl?: (u: string) => boolean): Promise<string> {
  const res = await fetchWithTimeout(url, PAGE_TIMEOUT_MS, 'text/html,application/xml;q=0.9,*/*;q=0.8');
  if (allowFinalUrl && res.url && !allowFinalUrl(res.url)) {
    throw new CrawlerHttpError(`Trang bị chuyển hướng ra ngoài trang hãng: ${res.url}`);
  }
  return (await readLimited(res, MAX_PAGE_BYTES, url)).toString('utf8');
}

/** Tải ảnh, chỉ nhận đúng định dạng ảnh (theo Content-Type, không theo tên file) */
export async function fetchImage(url: string): Promise<{ data: Buffer; ext: string; finalUrl: string }> {
  const res = await fetchWithTimeout(url, IMAGE_TIMEOUT_MS, 'image/*');
  const type = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  const ext = IMAGE_EXT[type];
  if (!ext) throw new CrawlerHttpError(`Không phải ảnh hợp lệ (${type || 'không rõ'}): ${url}`);
  const data = await readLimited(res, MAX_IMAGE_BYTES, url);
  return { data, ext, finalUrl: res.url || url };
}
