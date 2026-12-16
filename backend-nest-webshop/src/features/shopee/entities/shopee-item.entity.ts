import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/** Liên kết sản phẩm WebShop ↔ sản phẩm (item) trên Shopee, để lần sau cập nhật thay vì tạo trùng */
@Entity('shop_shopee_items')
@Index(['product_id', 'shop_id'], { unique: true })
export class ShopeeItem {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  product_id: number;

  @Column({ type: 'bigint' })
  shop_id: string;

  @Column({ type: 'bigint' })
  item_id: string;

  @Column({ type: 'int' })
  category_id: number;

  /** Lựa chọn lần đăng gần nhất (ngành hàng, thuộc tính, vận chuyển…) để mở lại form điền sẵn */
  @Column({ type: 'json', nullable: true })
  last_payload: Record<string, unknown> | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
