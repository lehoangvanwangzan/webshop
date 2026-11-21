import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { decimalTransformer } from '@shared/utils/decimal.transformer';

export type DiscountType = 'percentage' | 'fixed_amount';

/**
 * Mã giảm giá (bảng do Prisma tạo).
 * synchronize: false — bảng có FK campaign_id → shop_campaigns (chưa có entity),
 * TypeORM tự đồng bộ sẽ xoá FK này. Thay đổi cấu trúc làm bằng SQL tay (xem thư mục sql/).
 */
@Entity({ name: 'shop_coupons', synchronize: false })
export class Coupon {
  @PrimaryGeneratedColumn()
  id: number;

  /** Luôn lưu chữ in hoa */
  @Column({ length: 100 })
  coupon_code: string;

  @Column({ type: 'int', nullable: true })
  campaign_id: number | null;

  @Column({ type: 'enum', enum: ['percentage', 'fixed_amount'] })
  discount_type: DiscountType;

  /** percentage: 1–100 (%), fixed_amount: số tiền giảm */
  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    transformer: decimalTransformer,
  })
  discount_value: number;

  /** Giảm tối đa (chỉ áp dụng cho percentage) */
  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    nullable: true,
    transformer: decimalTransformer,
  })
  max_discount_amount: number | null;

  /** Giá trị đơn tối thiểu (tạm tính, chưa gồm phí ship) */
  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    nullable: true,
    transformer: decimalTransformer,
  })
  min_purchase_amount: number | null;

  /** null = không giới hạn lượt dùng */
  @Column({ type: 'int', nullable: true })
  max_usage_count: number | null;

  @Column({ default: 0 })
  current_usage_count: number;

  @Column({ type: 'datetime', precision: 3, nullable: true })
  validity_start: Date | null;

  @Column({ type: 'datetime', precision: 3, nullable: true })
  validity_end: Date | null;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn({
    type: 'datetime',
    precision: 3,
    default: () => 'CURRENT_TIMESTAMP(3)',
  })
  created_at: Date;

  @UpdateDateColumn({
    type: 'datetime',
    precision: 3,
    default: () => 'CURRENT_TIMESTAMP(3)',
    onUpdate: 'CURRENT_TIMESTAMP(3)',
  })
  updated_at: Date;
}
