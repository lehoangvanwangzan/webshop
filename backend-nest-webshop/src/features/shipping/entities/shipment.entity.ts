import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { decimalTransformer } from '@shared/utils/decimal.transformer';
import { ShippingProvider } from './shipping-provider.entity';
import { Order } from '@features/orders/entities/order.entity';

export type ShipmentStatus =
  | 'pending'
  | 'picked_up'
  | 'in_transit'
  | 'delivered'
  | 'failed';

/** Vận đơn của đơn hàng — tạo khi admin chuyển đơn sang "Đang giao" (synchronize: false) */
@Entity({ name: 'shop_shipments', synchronize: false })
export class Shipment {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  order_id: number;

  @Column()
  shipping_method_id: number;

  @Column()
  provider_id: number;

  /** Unique trên toàn hệ thống */
  @Column({ length: 100 })
  tracking_number: string;

  @Column({ type: 'text', nullable: true })
  sender_address: string | null;

  @Column({ type: 'text', nullable: true })
  recipient_address: string | null;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  shipping_fee: number;

  @Column({ type: 'datetime', precision: 3, nullable: true })
  shipped_date: Date | null;

  @Column({ type: 'datetime', precision: 3, nullable: true })
  expected_delivery_date: Date | null;

  @Column({ type: 'datetime', precision: 3, nullable: true })
  actual_delivery_date: Date | null;

  @Column({
    type: 'enum',
    enum: ['pending', 'picked_up', 'in_transit', 'delivered', 'failed'],
    default: 'pending',
  })
  status: ShipmentStatus;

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

  @ManyToOne(() => Order, (o) => o.shipments)
  @JoinColumn({ name: 'order_id' })
  order: Order;

  @ManyToOne(() => ShippingProvider)
  @JoinColumn({ name: 'provider_id' })
  provider: ShippingProvider;
}
