-- Module Vận chuyển & Đổi trả — bảng Prisma có sẵn, entity synchronize: false → chỉnh cấu trúc bằng SQL tay.

-- Prisma tạo updated_at không có DEFAULT → TypeORM insert sẽ lỗi
ALTER TABLE `shop_shipping_providers`
  MODIFY `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);
ALTER TABLE `shop_shipping_methods`
  MODIFY `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);
ALTER TABLE `shop_shipments`
  MODIFY `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);
ALTER TABLE `shop_return_requests`
  MODIFY `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);
ALTER TABLE `shop_refunds`
  MODIFY `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- Tiền: decimal(15,2) cho khớp với shop_orders.total_amount
ALTER TABLE `shop_shipments`
  MODIFY `shipping_fee` decimal(15,2) NOT NULL DEFAULT '0.00';
ALTER TABLE `shop_return_items`
  MODIFY `refund_amount` decimal(15,2) NOT NULL;
ALTER TABLE `shop_refunds`
  MODIFY `refund_amount` decimal(15,2) NOT NULL;
