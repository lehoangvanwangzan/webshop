-- Thông số kỹ thuật, bảo hành theo serial, yêu cầu báo giá.
-- Môi trường dev do TypeORM synchronize tự tạo; môi trường khác (synchronize = false) chạy file này 1 lần.
-- Tên index / khoá ngoại giữ nguyên tên TypeORM sinh ra để synchronize không tạo lại.

-- Sản phẩm: bảng thông số [{ name, value }] & thời hạn bảo hành mặc định (tháng)
ALTER TABLE `shop_products`
  ADD COLUMN `specs` json NULL,
  ADD COLUMN `warranty_months` int NOT NULL DEFAULT 12;

-- Serial thiết bị đã bán (tra cứu bảo hành)
CREATE TABLE IF NOT EXISTS `shop_warranty_serials` (
  `id` int NOT NULL AUTO_INCREMENT,
  `serial` varchar(100) NOT NULL,
  `order_id` int NOT NULL,
  `order_detail_id` int NOT NULL,
  `product_id` int NOT NULL,
  `warranty_months` int NOT NULL DEFAULT '12',
  `start_date` datetime(3) DEFAULT NULL,
  `end_date` datetime(3) DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `shop_warranty_serials_serial_key` (`serial`),
  KEY `shop_warranty_serials_order_id_idx` (`order_id`),
  KEY `FK_555a36bbfc0af4687cbc3e830b4` (`order_detail_id`),
  KEY `FK_f4d5b0bab02fb6ba80feb4473dc` (`product_id`),
  CONSTRAINT `FK_555a36bbfc0af4687cbc3e830b4` FOREIGN KEY (`order_detail_id`) REFERENCES `shop_order_details` (`id`) ON DELETE CASCADE,
  CONSTRAINT `FK_f4d5b0bab02fb6ba80feb4473dc` FOREIGN KEY (`product_id`) REFERENCES `shop_products` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Yêu cầu báo giá
CREATE TABLE IF NOT EXISTS `shop_quotes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `quote_number` varchar(30) NOT NULL,
  `access_token` varchar(64) NOT NULL,
  `customer_id` int DEFAULT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'pending',
  `contact_name` varchar(150) NOT NULL,
  `company_name` varchar(255) DEFAULT NULL,
  `tax_code` varchar(20) DEFAULT NULL,
  `email` varchar(255) NOT NULL,
  `phone` varchar(20) NOT NULL,
  `note` text,
  `admin_note` text,
  `subtotal` decimal(15,2) NOT NULL DEFAULT '0.00',
  `valid_until` date DEFAULT NULL,
  `quoted_at` datetime(3) DEFAULT NULL,
  `order_id` int DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `shop_quotes_quote_number_key` (`quote_number`),
  UNIQUE KEY `shop_quotes_access_token_key` (`access_token`),
  KEY `shop_quotes_customer_id_idx` (`customer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `shop_quote_items` (
  `id` int NOT NULL AUTO_INCREMENT,
  `quote_id` int NOT NULL,
  `product_id` int NOT NULL,
  `quantity` int NOT NULL,
  `unit_price` decimal(15,2) DEFAULT NULL,
  `note` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `shop_quote_items_quote_id_idx` (`quote_id`),
  KEY `FK_2fc45be16d233c03ed8322b3bd2` (`product_id`),
  CONSTRAINT `FK_2fc45be16d233c03ed8322b3bd2` FOREIGN KEY (`product_id`) REFERENCES `shop_products` (`id`) ON DELETE CASCADE,
  CONSTRAINT `FK_6c45011c091b53af6bed8d2d8c2` FOREIGN KEY (`quote_id`) REFERENCES `shop_quotes` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
