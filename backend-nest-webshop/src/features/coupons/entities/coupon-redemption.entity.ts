import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';
import { decimalTransformer } from '@shared/utils/decimal.transformer';

/** Lịch sử dùng mã — 1 dòng / đơn hàng có áp mã. synchronize: false như Coupon. */
@Entity({ name: 'shop_coupon_redemptions', synchronize: false })
export class CouponRedemption {
  /** bigint → mysql2 trả về string */
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  @Column()
  coupon_id: number;

  @Column()
  order_id: number;

  @Column()
  customer_id: number;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    transformer: decimalTransformer,
  })
  discount_amount: number;

  @CreateDateColumn({
    type: 'datetime',
    precision: 3,
    default: () => 'CURRENT_TIMESTAMP(3)',
  })
  redemption_date: Date;
}
