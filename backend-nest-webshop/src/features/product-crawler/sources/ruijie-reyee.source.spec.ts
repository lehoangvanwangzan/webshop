import { RuijieReyeeSource, extractJsonObject } from './ruijie-reyee.source';
import { modelKey, slugify } from '../product-crawler.service';

const URL_AP = 'https://reyee.ruijie.com/vi-vn/products/reyee-wireless/reyee-indoor-ap/rg-rap2260e/';

/** Rút gọn từ cấu trúc trang thật của reyee.ruijie.com */
const AP_HTML = `<html><head><title>RG-RAP2260(E) Reyee Wi-Fi 6 - Ruijie Reyee</title></head><body>
<script>const MODEL_NAME = 'RG-RAP2260(E)'</script>
<div class="swiper" id="previewSwiper"><div class="swiper-wrapper">
  <div class="swiper-slide"><img src="https://eo-sgp-cos.ruijie.com/FU/a.jpg" alt="RG-RAP2260(E) - 1"></div>
  <div class="swiper-slide"><img src="https://eo-sgp-cos.ruijie.com/FU/a.jpg" alt="RG-RAP2260(E) - 1"></div>
  <div class="swiper-slide"><img src="/FU/b.png" alt="RG-RAP2260(E) - 2"></div>
  <div class="swiper-slide"><img src="https://evil.example.com/x.jpg" alt="x"></div>
</div></div>
<div class="n-detail-info">
  <h1>Điểm truy cập gắn trần   RG-RAP2260 (E)</h1>
  <p><p>Kh&aacute;ch sạn, nhà hàng, v.v.</p></p>
</div>
<div class="n-detail-item"><div class="n-detail-item-title"><span>Tính năng</span></div>
  <div class="n-detail-page-content">
    <script>alert(1)</script>
    <h1 class="white">Hiệu suất cực cao<br>trong khu vực mật độ cao</h1>
    <p>Đoạn mô tả đủ dài để được giữ lại <b>trong</b> phần mô tả.</p>
    <p>Đoạn mô tả đủ dài để được giữ lại <b>trong</b> phần mô tả.</p>
    <p>Ngắn</p>
    <p>Có ký tự &lt;script&gt; nguy hiểm &amp; phải được escape đúng cách</p>
    <div class="icons">
      <div class="icon"><img class="icon-img on" src="/res/i1.png"><img class="icon-img" src="/res/i1-b.png"><div>AX3200<br>Wi-Fi 6</div></div>
    </div>
    <div class="row">Chữ nằm trực tiếp<div class="chart"><img src="https://eo-sgp-cos.ruijie.com/res/chart.png" alt="Biểu đồ" onerror="x()"></div></div>
    <ul><li>Mạng tự tổ chức</li><li>Quản lý <b>tập trung</b></li></ul>
    <video class="show-pc" src="https://eo-sgp-cos.ruijie.com/res/v.m4v"></video>
    <video class="show-mobile" poster="/res/p.png" src="https://eo-sgp-cos.ruijie.com/res/v.m4v"></video>
    <img src="https://evil.example.com/x.png">
    <img src="https://eo-sgp-cos.ruijie.com/res/img01_p.webp" class="phone-show">
    <div class="blank01"><img src="https://eo-sgp-cos.ruijie.com/res/blank_01.webp"></div>
    <p>Chữ nằm<br>trực tiếp</p>
    <h3>Tiêu đề phụ</h3>
  </div>
</div>
<div class="n-detail-item" id="keySpecification">
  <div class="description--p--m">
    <div class="content-subtitle--p--m">Wi-Fi Radio</div>
    <div class="detail--p--m"><span class="t-left--p--m">Radio design</span>
      <ul class="t-rigth--p--m"><li>Dual-radio<br />● 2.4 GHz: 4 x 4</li></ul></div>
    <div class="detail--p--m"><span class="t-left--p--m">Empty</span><ul class="t-rigth--p--m"></ul></div>
  </div>
  <div class="description--p--m">
    <div class="content-subtitle--p--m">Ports</div>
    <div class="detail--p--m"><span class="t-left--p--m">Radio design</span>
      <ul class="t-rigth--p--m"><li>Trùng tên</li></ul></div>
  </div>
</div>
</body></html>`;

describe('RuijieReyeeSource', () => {
  const src = new RuijieReyeeSource();

  it('chỉ chấp nhận URL sản phẩm https trên reyee.ruijie.com/vi-vn/products', () => {
    expect(src.isProductUrl(URL_AP)).toBe(true);
    expect(src.isProductUrl('http://reyee.ruijie.com/vi-vn/products/a/b/c/')).toBe(false);
    expect(src.isProductUrl('https://reyee.ruijie.com.evil.com/vi-vn/products/a/')).toBe(false);
    expect(src.isProductUrl('https://reyee.ruijie.com/vi-vn/about')).toBe(false);
    expect(src.isProductUrl('not a url')).toBe(false);
  });

  it('chỉ tải ảnh từ máy chủ *.ruijie.com', () => {
    expect(src.isImageUrl('https://eo-sgp-cos.ruijie.com/a.jpg')).toBe(true);
    expect(src.isImageUrl('https://ruijie.com.evil.com/a.jpg')).toBe(false);
    expect(src.isImageUrl('http://eo-sgp-cos.ruijie.com/a.jpg')).toBe(false);
  });

  it('đọc model, tên, mô tả ngắn, ảnh', () => {
    const p = src.parseProduct(AP_HTML, URL_AP);
    expect(p.model).toBe('RG-RAP2260(E)');
    expect(p.name).toBe('Điểm truy cập gắn trần RG-RAP2260 (E)');
    expect(p.short_description).toBe('Khách sạn, nhà hàng, v.v.');
    expect(p.group).toBe('reyee-wireless/reyee-indoor-ap');
    // bỏ trùng, đổi URL tương đối thành tuyệt đối, loại ảnh ngoài hãng
    expect(p.image_urls).toEqual(['https://eo-sgp-cos.ruijie.com/FU/a.jpg', 'https://reyee.ruijie.com/FU/b.png']);
  });

  it('đọc bảng thông số, xuống dòng theo <br>, bỏ "●", đặt tên khác cho dòng trùng', () => {
    const p = src.parseProduct(AP_HTML, URL_AP);
    expect(p.specs).toEqual([
      { name: 'Radio design', value: 'Dual-radio\n2.4 GHz: 4 x 4' },
      { name: 'Ports - Radio design', value: 'Trùng tên' },
    ]);
  });

  it('mô tả giữ đúng thứ tự trang hãng: tiêu đề, chữ, ảnh, danh sách, video; bỏ script, trùng lặp, bản mobile', () => {
    const p = src.parseProduct(AP_HTML, URL_AP);
    expect(p.description).toBe(
      [
        '<h2>Hiệu suất cực cao trong khu vực mật độ cao</h2>',
        '<p>Đoạn mô tả đủ dài để được giữ lại trong phần mô tả.</p>',
        '<p>Ngắn</p>',
        '<p>Có ký tự &lt;script&gt; nguy hiểm &amp; phải được escape đúng cách</p>',
        // icon "hover" (không có class on) bị bỏ, URL tương đối → tuyệt đối
        '<p><img src="https://reyee.ruijie.com/res/i1.png" alt="" loading="lazy"></p>',
        '<p>AX3200<br>Wi-Fi 6</p>',
        '<p>Chữ nằm trực tiếp</p>',
        '<p><img src="https://eo-sgp-cos.ruijie.com/res/chart.png" alt="Biểu đồ" loading="lazy"></p>',
        '<ul><li>Mạng tự tổ chức</li><li>Quản lý tập trung</li></ul>',
        '<p><video src="https://eo-sgp-cos.ruijie.com/res/v.m4v" controls muted loop playsinline preload="metadata"></video></p>',
        '<h3>Tiêu đề phụ</h3>',
      ].join('\n'),
    );
    // bỏ ảnh bản điện thoại (phone-show), ảnh đệm blank_*, chữ trùng chỉ khác chỗ xuống dòng
    expect(p.description).not.toMatch(/alert|onerror|evil\.example|i1-b\.png|img01_p|blank_01|Chữ nằm<br>/);
    expect(p.description_images).toEqual([
      'https://reyee.ruijie.com/res/i1.png',
      'https://eo-sgp-cos.ruijie.com/res/chart.png',
    ]);
  });

  it('dùng thông số nhúng trong JS khi trang không có bảng (dòng e-Lighten)', () => {
    const html = `<div class="n-detail-info"><h1>RG-NBF2100S</h1></div>
      <script>const MODEL_NAME = 'RG-NBF2100S'
      var data = {"parameters":[{"name":"Số cổng","value":"16"},{"name":"Ghi chú","value":"a<br>b {x}"},{"name":"Số cổng","value":"dup"}]};
      </script>`;
    const p = src.parseProduct(html, URL_AP);
    expect(p.specs).toEqual([
      { name: 'Số cổng', value: '16' },
      { name: 'Ghi chú', value: 'a\nb {x}' },
    ]);
  });

  it('báo lỗi khi không tìm thấy model (trang 404 / đổi giao diện)', () => {
    expect(() => src.parseProduct('<html><title>404</title></html>', URL_AP)).toThrow(/model/);
  });

  it('đọc sitemap: chỉ lấy trang sản phẩm, bỏ trang nhóm và URL trùng', async () => {
    const xml = `<urlset>
      <url><loc>${URL_AP}</loc></url>
      <url><loc>${URL_AP}</loc></url>
      <url><loc>https://reyee.ruijie.com/vi-vn/products/cloud/</loc></url>
      <url><loc>https://reyee.ruijie.com/vi-vn/products/reyee-switch/l2-managed-switch/rg-nbs3100-24gt4sfp-v2/</loc></url>
    </urlset>`;
    const items = await src.listProducts(async () => xml);
    expect(items.map((i) => i.model_hint)).toEqual(['RG-NBS3100-24GT4SFP-V2', 'RG-RAP2260E']); // sắp theo nhóm
    expect(items[0].group).toBe('reyee-switch/l2-managed-switch');
    expect(items[0].group_label).toBe('Reyee Switch / L2 Managed Switch');
  });
});

describe('helpers', () => {
  it('extractJsonObject bỏ qua ngoặc trong chuỗi', () => {
    const text = 'var data = {"a":"}{","b":{"c":1}}; rest';
    expect(extractJsonObject(text, text.indexOf('{'))).toBe('{"a":"}{","b":{"c":1}}');
    expect(extractJsonObject('{"a":1', 0)).toBeNull();
  });

  it('modelKey khớp SKU trong shop với slug trên trang hãng', () => {
    expect(modelKey('RG-RAP2260(E)')).toBe(modelKey('rg-rap2260e'));
    expect(modelKey('RG-ES126S-P V2')).toBe(modelKey('es126spv2'));
    expect(modelKey('RG-RAP2260(E)')).not.toBe(modelKey('RG-RAP2260'));
  });

  it('slugify tạo slug an toàn', () => {
    expect(slugify('RG-RAP2260(E)')).toBe('rg-rap2260-e');
    expect(slugify('RG-WALL 1600-Z5100-S')).toBe('rg-wall-1600-z5100-s');
  });
});
