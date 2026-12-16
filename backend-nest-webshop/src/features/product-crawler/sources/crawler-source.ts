/** Một sản phẩm trong danh sách của trang hãng (chưa đọc trang chi tiết) */
export interface CrawlListItem {
  url: string;
  /** Mã nhóm sản phẩm trên trang hãng, VD "reyee-switch/unmanaged-switch" */
  group: string;
  /** Tên nhóm dễ đọc, VD "Reyee Switch / Unmanaged Switch" */
  group_label: string;
  /** Model đoán từ URL — chỉ để hiển thị và so khớp, model thật lấy ở trang chi tiết */
  model_hint: string;
  /** Ảnh đại diện nếu trang danh sách có sẵn (đỡ phải đọc từng trang chi tiết) */
  thumbnail?: string;
}

/** Dữ liệu đã đọc từ trang chi tiết sản phẩm của hãng */
export interface CrawledProduct {
  source_url: string;
  /** Mã model của hãng, dùng làm SKU */
  model: string;
  name: string;
  short_description: string;
  /**
   * HTML dựng lại từ phần mô tả của hãng (h2/h3/p/ul/img/video, chữ đã escape).
   * Ảnh vẫn trỏ về trang hãng — khi nhập, service tải về và thay bằng đường dẫn nội bộ.
   */
  description: string;
  /** Các URL ảnh xuất hiện trong `description` (cả poster của video) */
  description_images: string[];
  specs: { name: string; value: string }[];
  image_urls: string[];
  group: string;
}

/** Một trang hãng có thể cào. Thêm hãng mới = viết thêm một class thực thi interface này. */
export interface CrawlerSource {
  readonly code: string;
  readonly name: string;
  /** Tên thương hiệu để gợi ý chọn sẵn trong shop */
  readonly brandName: string;
  readonly homeUrl: string;
  /** Chỉ cho phép đọc URL thuộc trang hãng (chống SSRF) */
  isProductUrl(url: string): boolean;
  /** Chỉ cho phép tải ảnh từ các máy chủ của hãng */
  isImageUrl(url: string): boolean;
  listProducts(fetchText: (url: string) => Promise<string>): Promise<CrawlListItem[]>;
  parseProduct(html: string, url: string): CrawledProduct;
}
