-- Các module Cài đặt / Mã giảm giá / Đánh giá / Yêu thích dùng bảng Prisma có sẵn với entity synchronize: false
-- (TypeORM sẽ xoá FK tới các bảng chưa có entity như shop_campaigns nếu tự đồng bộ) → chỉnh cấu trúc bằng SQL tay.

-- Prisma tạo updated_at không có DEFAULT → TypeORM insert sẽ lỗi "Field 'updated_at' doesn't have a default value"
ALTER TABLE `shop_system_settings`
  MODIFY `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

ALTER TABLE `shop_coupons`
  MODIFY `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

ALTER TABLE `shop_product_reviews`
  MODIFY `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

ALTER TABLE `shop_product_rating_summary`
  MODIFY `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

ALTER TABLE `shop_review_responses`
  MODIFY `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

ALTER TABLE `shop_wishlists`
  MODIFY `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- Tiền: decimal(15,2) cho khớp với shop_products.price / shop_orders.total_amount
ALTER TABLE `shop_coupons`
  MODIFY `discount_value` decimal(15,2) NOT NULL,
  MODIFY `max_discount_amount` decimal(15,2) DEFAULT NULL,
  MODIFY `min_purchase_amount` decimal(15,2) DEFAULT NULL;

ALTER TABLE `shop_coupon_redemptions`
  MODIFY `discount_amount` decimal(15,2) NOT NULL;

ALTER TABLE `shop_orders`
  MODIFY `discount_amount` decimal(15,2) NOT NULL DEFAULT '0.00';

-- Mỗi khách chỉ đánh giá 1 lần cho mỗi sản phẩm
ALTER TABLE `shop_product_reviews`
  ADD UNIQUE KEY `shop_product_reviews_product_customer_key` (`product_id`, `customer_id`);
