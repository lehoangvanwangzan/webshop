# WebShop → Shopee: tự điền sản phẩm

Extension Chrome (Manifest V3) đăng sản phẩm WebShop lên Kênh Người Bán Shopee **không cần Shopee Open Platform**:
mở trang *Thêm 1 sản phẩm mới* trên tài khoản bạn đang đăng nhập và tự điền form. **Extension không bao giờ bấm Lưu.**

## Cài đặt
1. Mở `chrome://extensions` → bật **Developer mode**.
2. **Load unpacked** → chọn thư mục `extension-shopee-filler`.
3. Tải lại trang quản trị WebShop (http://localhost:5173 hoặc 5174).
4. Đăng nhập https://banhang.shopee.vn trên cùng trình duyệt.

## Cách dùng
1. WebShop → **Quản lý sản phẩm** → nút **S** ở sản phẩm → kiểm tra tên, mô tả, giá, kho, thương hiệu, cân nặng, kích thước.
2. Bấm **Mở Shopee & tự điền** → tab mới mở trang Thêm sản phẩm, bảng "WebShop → Shopee" ở góc phải hiện tiến độ:
   - Bước 1: tải ảnh (tự chuyển về JPEG vuông nền trắng, tối đa 9 ảnh, tải lần lượt từng ảnh) + tên → bấm *Tiếp theo*.
   - Bước 2:
     - Mô tả, thương hiệu.
     - **Thông tin chi tiết** suy ra từ *thông số kỹ thuật* của sản phẩm WebShop: loại/số anten, số cổng LAN, chuẩn Wi-Fi,
       tốc độ, kích thước, hạn & loại bảo hành (theo `warranty_months`), loại thiết bị… Thông số khác tên được ghép theo
       tên thuộc tính. Thuộc tính không suy ra được (chứng nhận, nhà sản xuất…) được liệt kê "Chưa điền".
     - **Phân loại hàng**: nhóm "Model", mỗi phân loại có ảnh (lấy từ ảnh sản phẩm), giá, kho, SKU. Sản phẩm không có biến thể
       → 1 phân loại là chính nó. Phân loại Shopee tự thêm từ "sản phẩm tiêu chuẩn" bị xoá trước.
     - Cân nặng (gram), kích thước đóng gói (cm), SKU sản phẩm.
3. Tự kiểm tra: **ngành hàng** (Shopee gợi ý theo tên), **thuộc tính**, **vận chuyển**, rồi bấm *Lưu & Ẩn* / *Lưu & Hiển thị*.

Nút **Điền lại** trên bảng tiến độ (hoặc trong popup extension) điền lại sản phẩm gần nhất vào form đang mở.

## Lưu ý
- Thêm phân loại khác (VD bản có/không nguồn) trong form WebShop → nút **Thêm phân loại** (tên tối đa 20 ký tự).
- Quy tắc ghép thuộc tính nằm trong `RULES` (shopee-filler.js) — thêm quy tắc khi gặp ngành hàng mới.
- Shop phải **bật ít nhất 1 kênh vận chuyển** (Kênh Người Bán → Vận chuyển → Cài đặt vận chuyển), nếu không Shopee không cho lưu.
- Thương hiệu được chọn theo tên (không phân biệt hoa thường). Không có trên Shopee → bạn tự chọn hoặc "No brand".
- Shopee đổi giao diện thì bộ chọn có thể cần sửa: các trường được tìm theo `data-product-edit-field-unique-id`
  (`images`, `name`, `description`, `brandAndAttributes`, `price`/`priceModel_*`, `stock`/`stockModel_*`, `weight`,
  `dimension.length|width|height`, `parentSku`).

## Bảo mật
- Chỉ nhận dữ liệu từ trang chạy trên `http://localhost` / `127.0.0.1`; chỉ tải ảnh từ các địa chỉ đó.
- Không đọc/gửi cookie hay mật khẩu Shopee; mọi thao tác diễn ra trong tab bạn đang đăng nhập.
