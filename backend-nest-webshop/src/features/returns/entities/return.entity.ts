import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { decimalTransformer } from '@shared/utils/decimal.transformer';
import { Order } from '@features/orders/entities/order.entity';
import { Customer } from '@features/customers/entities/customer.entity';
import { Product } from '@features/products/entities/product.entity';

/*
 * Đổi trả & hoàn tiền — các bảng do Prisma tạo, synchronize: false (chỉnh cấu trúc bằng SQL tay).
 */

@Entity({ name: 'shop_return_reasons', synchronize: false })
export class ReturnReason {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 100 })
  reason_name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn({
    type: 'datetime',
    precision: 3,
    default: () => 'CURRENT_TIMESTAMP(3)',
  })
  created_at: Date;
}

export type ReturnStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'received'
  | 'refunded';

@Entity({ name: 'shop_return_requests', synchronize: false })
export class ReturnRequest {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  order_id: number;

  @Column()
  customer_id: number;

  @Column()
  return_reason_id: number;

  /** Ghi chú của khách; admin từ chối sẽ nối thêm lý do vào đây */
  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({
    type: 'enum',
    enum: ['pending', 'approved', 'rejected', 'received', 'refunded'],
    default: 'pending',
  })
  status: ReturnStatus;

  @Column({
    type: 'datetime',
    precision: 3,
    default: () => 'CURRENT_TIMESTAMP(3)',
  })
  requested_date: Date;

  @Column({ type: 'datetime', precision: 3, nullable: true })
  approved_date: Date | null;

  @Column({ type: 'datetime', precision: 3, nullable: true })
  estimated_return_date: Date | null;

  @Column({ type: 'datetime', precision: 3, nullable: true })
  received_date: Date | null;

  @Column({ type: 'datetime', precision: 3, nullable: true })
  refunded_date: Date | null;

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

  @ManyToOne(() => Order)
  @JoinColumn({ name: 'order_id' })
  order: Order;

  @ManyToOne(() => Customer)
  @JoinColumn({ name: 'customer_id' })
  customer: Customer;

  @ManyToOne(() => ReturnReason)
  @JoinColumn({ name: 'return_reason_id' })
  reason: ReturnReason;

  @OneToMany(() => ReturnItem, (i) => i.request)
  items: ReturnItem[];

  @OneToMany(() => Refund, (r) => r.request)
  refunds: Refund[];
}

export type ItemCondition = 'new' | 'used' | 'damaged';

@Entity({ name: 'shop_return_items', synchronize: false })
export class ReturnItem {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  return_request_id: number;

  /** id dòng trong shop_order_details */
  @Column()
  order_item_id: number;

  @Column()
  product_id: number;

  @Column()
  quantity: number;

  @Column({ type: 'enum', enum: ['new', 'used', 'damaged'], default: 'used' })
  condition: ItemCondition;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    transformer: decimalTransformer,
  })
  refund_amount: number;

  @CreateDateColumn({
    type: 'datetime',
    precision: 3,
    default: () => 'CURRENT_TIMESTAMP(3)',
  })
  created_at: Date;

  @ManyToOne(() => ReturnRequest, (r) => r.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'return_request_id' })
  request: ReturnRequest;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;
}

export type RefundMethod =
  | 'original_payment'
  | 'store_credit'
  | 'bank_transfer';

@Entity({ name: 'shop_refunds', synchronize: false })
export class Refund {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  return_request_id: number;

  @Column()
  order_id: number;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    transformer: decimalTransformer,
  })
  refund_amount: number;

  @Column({
    type: 'enum',
    enum: ['original_payment', 'store_credit', 'bank_transfer'],
  })
  refund_method: RefundMethod;

  /** Mã giao dịch chuyển khoản / hoàn tiền của ngân hàng hoặc cổng thanh toán */
  @Column({ type: 'varchar', length: 100, nullable: true })
  transaction_id: string | null;

  @Column({
    type: 'enum',
    enum: ['pending', 'processing', 'completed', 'failed'],
    default: 'pending',
  })
  status: 'pending' | 'processing' | 'completed' | 'failed';

  @Column({ type: 'datetime', precision: 3, nullable: true })
  refund_date: Date | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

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

  @ManyToOne(() => ReturnRequest, (r) => r.refunds)
  @JoinColumn({ name: 'return_request_id' })
  request: ReturnRequest;
}
