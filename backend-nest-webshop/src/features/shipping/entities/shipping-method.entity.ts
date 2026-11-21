import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

/** Gói dịch vụ của đơn vị vận chuyển — mỗi đơn vị có sẵn gói "Tiêu chuẩn" (synchronize: false) */
@Entity({ name: 'shop_shipping_methods', synchronize: false })
export class ShippingMethod {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  provider_id: number;

  @Column({ length: 100 })
  method_name: string;

  @Column({ type: 'int', nullable: true })
  estimated_days: number | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  fee_formula: string | null;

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
