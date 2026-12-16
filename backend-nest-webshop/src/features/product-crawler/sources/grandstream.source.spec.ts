import { GrandstreamSource, modelFromName } from './grandstream.source';

const LIST_HTML = `
<div class="products row">
  <div class="product-small col product type-product product_cat-bo-phat-wifi-inwall product_cat-thiet-bi-mang">
    <div class="col-inner"><div class="product-small box"><div class="box-image"><div class="image-zoom">
      <a href="/bo-phat-wi-fi-7-am-tuong-gwn7670wm" aria-label="Bộ phát Wi-Fi 7 Âm tường GWN7670WM">
        <img src="data:image/svg+xml;base64,AAAA" data-src="/wp-content/uploads/2025/06/GWN7670WM_1-1-250x250.png">
      </a></div></div>
      <div class="box-text"><p class="category">Bộ phát wifi Inwall</p>
        <div class="name product-title"><a href="/bo-phat-wi-fi-7-am-tuong-gwn7670wm">Bộ phát Wi-Fi 7 Âm tường GWN7670WM</a></div>
      </div></div></div>
  </div>
  <div class="product-small col product type-product product_cat-switch-gigabit product_cat-thiet-bi-mang">
    <div class="box-image"><a href="https://grandstream.com.vn/switch-gwn7801"><img data-src="https://evil.example.com/x.png"></a></div>
    <p class="category">Thiết bị mạng</p><div class="name"><a>Switch Layer 2+ GWN7801</a></div>
  </div>
  <div class="product-small col product type-product product_cat-thiet-bi-mang">
    <div class="box-image"><a href="https://other.example.com/hack"><img></a></div>
    <div class="name"><a>Không thuộc site</a></div>
  </div>
</div>
<nav class="woocommerce-pagination"><ul>
  <li><a class="page-number" href="/thiet-bi-mang/page/2">2</a></li>
  <li><a class="page-number" href="/thiet-bi-mang/page/6">6</a></li>
  <li><a class="next page-number" href="/thiet-bi-mang/page/2">›</a></li>
</ul></nav>`;

const PRODUCT_HTML = `
<div class="product-main"><h1 class="product-title">Bộ phát Wi-Fi 7 Âm tường GWN7670WM</h1>
  <div class="woocommerce-product-gallery">
    <div class="woocommerce-product-gallery__image"><a href="/wp-content/uploads/2025/06/GWN7670WM_1-1.png"><img src="x"></a></div>
    <div class="woocommerce-product-gallery__image"><a href="/wp-content/uploads/2025/06/GWN7670WM_2-600x600.png"><img src="x"></a></div>
    <div class="woocommerce-product-gallery__image"><a href="https://cdn.other.com/a.png"><img src="x"></a></div>
  </div>
  <div class="product-short-description"><ul><li>Chuẩn Wi-Fi 7 mới nhất</li><li>Thiết kế âm tường</li></ul></div>
  <div class="product_meta"><span class="sku_wrapper">Model: <span class="sku">GWN7670WM</span></span>
    <span class="posted_in"><a href="/thiet-bi-mang">Thiết bị mạng</a>, <a href="/bo-phat-wifi-inwall">Bộ phát wifi Inwall</a></span></div>
</div>
<div class="product-page-sections"><div class="panel entry-content"><div class="luanlt_content_tab">
  <div id="ftwp-container-outer"><nav><h3>Nội dung</h3><ol><li>Mục lục</li></ol></nav></div>
  <div id="ftwp-postcontent">
    <p>Bộ phát <strong>GWN7670WM</strong> là giải pháp mạng không dây.</p>
    <figure><img src="data:image/svg+xml;base64,AAAA" data-src="/wp-content/uploads/2025/06/Web_content-1024x640.png" alt="Ảnh mô tả"></figure>
    <h2>Tốc độ vượt trội</h2><p>Wi-Fi 7 nhanh.</p>
    <h2>Thông số kỹ thuật cơ bản</h2>
    <p><strong>Tên sản phẩm:</strong>&nbsp;Bộ phát Wi-Fi 7<br><strong>Kích thước:</strong>&nbsp;150mm x 106mm<br><strong>SKU:</strong>&nbsp;GWN7670WM</p>
    <ul><li><strong>Cổng mạng</strong>: 1 cổng 2.5G PoE+</li><li><strong>Kích thước</strong>: trùng nên bỏ</li></ul>
    <h2>Tại sao chọn</h2><p>Chú thích: không phải thông số</p>
  </div>
</div></div></div>`;

describe('GrandstreamSource', () => {
  const source = new GrandstreamSource();

  it('chỉ chấp nhận URL một cấp trên grandstream.com.vn', () => {
    expect(source.isProductUrl('https://grandstream.com.vn/bo-phat-wifi-6-gwn7660')).toBe(true);
    expect(source.isProductUrl('https://grandstream.com.vn/thiet-bi-mang/page/2')).toBe(false);
    expect(source.isProductUrl('http://grandstream.com.vn/abc')).toBe(false);
    expect(source.isProductUrl('https://grandstream.com.vn.evil.com/abc')).toBe(false);
    expect(source.isImageUrl('https://grandstream.com.vn/wp-content/uploads/a.png')).toBe(true);
    expect(source.isImageUrl('https://grandstream.com.vn/wp-admin/a.png')).toBe(false);
  });

  it('đoán model từ tên, ưu tiên tiền tố của hãng', () => {
    expect(modelFromName('Bộ phát Wi-Fi 7 Âm tường GWN7670WM')).toBe('GWN7670WM');
    expect(modelFromName('GWN7661E – Bộ Phát Wi-Fi 6 AX3000 Âm Tường')).toBe('GWN7661E');
    expect(modelFromName('Module quang 10Gbps F-SM1310-10KM-10G')).toBe('F-SM1310-10KM-10G');
    expect(modelFromName('Phần mềm quản lý')).toBe('');
  });

  it('đọc thẻ sản phẩm và số trang của danh mục', () => {
    expect(source.lastPageOf(LIST_HTML)).toBe(6);
    const items = source.parseListPage(LIST_HTML);
    expect(items).toEqual([
      {
        url: 'https://grandstream.com.vn/bo-phat-wi-fi-7-am-tuong-gwn7670wm',
        group: 'bo-phat-wifi-inwall',
        group_label: 'Thiết bị mạng / Bộ phát wifi Inwall',
        model_hint: 'GWN7670WM',
        thumbnail: 'https://grandstream.com.vn/wp-content/uploads/2025/06/GWN7670WM_1-1-250x250.png',
      },
      {
        url: 'https://grandstream.com.vn/switch-gwn7801',
        group: 'thiet-bi-mang',
        group_label: 'Thiết bị mạng',
        model_hint: 'GWN7801',
      },
    ]);
  });

  it('đọc trang chi tiết: model, ảnh gốc, mô tả, thông số', () => {
    const p = source.parseProduct(PRODUCT_HTML, 'https://grandstream.com.vn/bo-phat-wi-fi-7-am-tuong-gwn7670wm');
    expect(p.model).toBe('GWN7670WM');
    expect(p.name).toBe('Bộ phát Wi-Fi 7 Âm tường GWN7670WM');
    expect(p.short_description).toBe('Chuẩn Wi-Fi 7 mới nhất; Thiết kế âm tường');
    expect(p.image_urls).toEqual([
      'https://grandstream.com.vn/wp-content/uploads/2025/06/GWN7670WM_1-1.png',
      'https://grandstream.com.vn/wp-content/uploads/2025/06/GWN7670WM_2.png',
    ]);
    expect(p.specs).toEqual([
      { name: 'Kích thước', value: '150mm x 106mm' },
      { name: 'SKU', value: 'GWN7670WM' },
      { name: 'Cổng mạng', value: '1 cổng 2.5G PoE+' },
    ]);
    expect(p.group).toBe('bo-phat-wifi-inwall');
    expect(p.description_images).toEqual(['https://grandstream.com.vn/wp-content/uploads/2025/06/Web_content-1024x640.png']);
    expect(p.description).toContain('<h2>Tốc độ vượt trội</h2>');
    expect(p.description).not.toContain('Mục lục');
    expect(p.description).not.toContain('data:image');
  });

  it('báo lỗi khi không phải trang sản phẩm', () => {
    expect(() => source.parseProduct('<html><h1>Tin tức</h1></html>', 'https://grandstream.com.vn/blog')).toThrow();
  });
});
