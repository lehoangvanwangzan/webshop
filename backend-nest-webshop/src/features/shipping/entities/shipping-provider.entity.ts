import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { decimalTransformer } from '@shared/utils/decimal.transformer';

/** Đơn vị vận chuyển (GHN, GHTK...) — bảng Prisma, synchronize: false */
@Entity({ name: 'shop_shipping_providers', synchronize: false })
export class ShippingProvider {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 100 })
  provider_name: string;

  @Column({ length: 50 })
  provider_code: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  api_endpoint: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true, select: false })
  api_key: string | null;

  @Column({ default: true })
  is_active: boolean;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  base_fee: number;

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
