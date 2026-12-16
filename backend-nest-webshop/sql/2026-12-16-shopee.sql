-- Kết nối Shopee Open Platform (đăng sản phẩm lên Kênh Người Bán)
-- Môi trường dev tự tạo bảng (TypeORM synchronize); chạy file này cho production.

CREATE TABLE IF NOT EXISTS shop_shopee_shops (
  shop_id            BIGINT       NOT NULL PRIMARY KEY,
  shop_name          VARCHAR(255) NULL,
  env                VARCHAR(10)  NOT NULL,
  access_token       VARCHAR(512) NOT NULL,
  refresh_token      VARCHAR(512) NOT NULL,
  access_expires_at  DATETIME     NOT NULL,
  refresh_expires_at DATETIME     NOT NULL,
  created_at         DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at         DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS shop_shopee_items (
  id           INT         NOT NULL AUTO_INCREMENT PRIMARY KEY,
  product_id   INT         NOT NULL,
  shop_id      BIGINT      NOT NULL,
  item_id      BIGINT      NOT NULL,
  category_id  INT         NOT NULL,
  last_payload JSON        NULL,
  created_at   DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at   DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_shopee_item_product_shop (product_id, shop_id),
  CONSTRAINT fk_shopee_item_product FOREIGN KEY (product_id) REFERENCES shop_products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
