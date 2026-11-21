# Thu thập sản phẩm Việt Tuấn (Chrome extension)

Thu thập thông tin sản phẩm từ [viettuans.vn](https://viettuans.vn) và xuất ra file JSON / CSV.

## Cài đặt

1. Mở Chrome (hoặc Edge, Cốc Cốc), vào `chrome://extensions`.
2. Bật **Chế độ dành cho nhà phát triển** (Developer mode) ở góc phải.
3. Bấm **Tải tiện ích đã giải nén** (Load unpacked) và chọn thư mục `extension-viettuans-scraper`.
4. Ghim biểu tượng extension lên thanh công cụ cho tiện.

Sửa code xong thì bấm nút tải lại (↻) của extension trong `chrome://extensions`.

## Cách dùng

**Thu thập nhanh một sản phẩm hoặc một danh mục**
Mở trang đó trên viettuans.vn → bấm biểu tượng extension → **Thu thập trang đang mở**.
Với trang danh mục, extension tự đi hết các trang `/page/2`, `/page/3`...

**Thu thập toàn bộ (~3.000 sản phẩm)**
Bấm **Mở bảng điều khiển** → **Thu thập toàn bộ sản phẩm (theo sitemap)**.
Với độ trễ mặc định 1,5 giây, mất khoảng 1–2 giờ. Giữ tab bảng điều khiển mở trong lúc chạy.

**Tạm dừng / dừng / tiếp tục**
Tiến độ được lưu sau mỗi sản phẩm. Lỡ đóng tab thì mở lại bảng điều khiển và bấm **Tiếp tục thu thập**.

**Cập nhật lại giá**
Bỏ chọn **Bỏ qua sản phẩm đã thu thập** rồi chạy lại link danh mục — sản phẩm cũ được ghi đè bằng dữ liệu mới.

**Xuất dữ liệu**
- **Tải CSV**: mở được bằng Excel (UTF-8 có BOM, đúng tiếng Việt). Ô thông số và danh sách ảnh xuống dòng trong cùng một ô.
- **Tải CSV (không kèm mô tả)**: nhẹ hơn nhiều, dễ xem trong Excel.
- **Tải JSON**: đầy đủ nhất, gồm cả mô tả HTML và thông số dạng mảng.

Ô lọc phía trên bảng cũng áp dụng cho file xuất (chỉ xuất các sản phẩm đang lọc).

## Dữ liệu thu được

| Trường | Ý nghĩa |
|---|---|
| `url`, `name`, `sku`, `brand` | Link gốc, tên, mã sản phẩm, hãng |
| `category_path` | Danh mục theo breadcrumb, VD `["Bộ phát Wifi", "Wifi Grandstream"]` |
| `price`, `old_price`, `price_text` | Giá bán (số, `null` nếu "Liên hệ"), giá gốc khi có khuyến mãi, giá hiển thị |
| `in_stock`, `stock_text` | Còn hàng (true/false), chữ hiển thị ("Sẵn hàng"...) |
| `warranty` | Thời gian bảo hành, VD "12 tháng" |
| `short_description` | Mô tả ngắn cạnh giá (giữ xuống dòng) |
| `description_html` | Mô tả chi tiết, đã bỏ script/style/class, link ảnh chuyển thành link tuyệt đối |
| `specs` | Bảng thông số: `[{ name, value }]` |
| `images` | Link ảnh gốc (không phải ảnh thu nhỏ), ảnh đại diện đứng đầu |
| `rating_count`, `views` | Số đánh giá, lượt xem |
| `scraped_at` | Thời điểm thu thập |

## Cách hoạt động

- Không có API: extension tải HTML từng trang và đọc DOM (`lib/parser.js`). Nếu Việt Tuấn đổi giao diện, chỉ cần sửa selector trong file này.
- Việc thu thập chạy trong tab bảng điều khiển (không chạy nền trong service worker vì Chrome tắt service worker sau ~30 giây không hoạt động).
- Dữ liệu lưu trong IndexedDB của extension, chỉ nằm trên trình duyệt này. Gỡ extension là mất dữ liệu — hãy xuất file trước.

## Lưu ý khi sử dụng

- Extension tải tuần tự từng trang, nghỉ giữa các lần tải (mặc định 1,5 giây, tối thiểu 1 giây), tự chậm lại khi website trả lỗi 429/503 và không truy cập các đường dẫn bị `robots.txt` chặn. Đừng giảm độ trễ để tránh gây tải cho website nguồn.
- Mô tả, hình ảnh và nội dung trên viettuans.vn thuộc bản quyền của Việt Tuấn. Dữ liệu thu thập phù hợp để tham khảo giá, đối chiếu danh mục, thông số kỹ thuật. Muốn đăng lại mô tả hoặc hình ảnh lên website khác cần có sự đồng ý của Việt Tuấn.

## Cấu trúc thư mục

```
manifest.json      Khai báo extension (Manifest V3)
popup.html/.js     Cửa sổ nhỏ khi bấm biểu tượng extension
dashboard.*        Bảng điều khiển: thu thập, tiến độ, bảng dữ liệu, xuất file
lib/parser.js      Đọc dữ liệu từ HTML trang sản phẩm / danh mục / sitemap
lib/crawler.js     Hàng đợi, độ trễ, thử lại, tạm dừng / tiếp tục
lib/db.js          Lưu trữ IndexedDB
lib/exporter.js    Xuất JSON / CSV
```
