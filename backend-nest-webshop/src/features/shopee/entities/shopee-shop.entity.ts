import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/** Shop Shopee đã cấp quyền cho app (OAuth). Token lưu ở server, không bao giờ trả về trình duyệt. */
@Entity('shop_shopee_shops')
export class ShopeeShop {
  /** shop_id của Shopee */
  @PrimaryColumn({ type: 'bigint' })
  shop_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  shop_name: string | null;

  /** test | live — token của môi trường này không dùng được ở môi trường kia */
  @Column({ type: 'varchar', length: 10 })
  env: string;

  @Column({ type: 'varchar', length: 512, select: false })
  access_token: string;

  @Column({ type: 'varchar', length: 512, select: false })
  refresh_token: string;

  @Column({ type: 'datetime' })
  access_expires_at: Date;

  @Column({ type: 'datetime' })
  refresh_expires_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
