import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Product } from '@features/products/entities/product.entity';
import { OrderDetail } from '@features/orders/entities/order-detail.entity';

/**
 * Số serial của thiết bị đã bán — dùng để tra cứu bảo hành.
 * Bảng mới (không có trong schema Prisma) → TypeORM tự tạo ở môi trường dev,
 * môi trường khác chạy sql/2026-11-21-warranty-quotes.sql.
 */
@Entity('shop_warranty_serials')
export class WarrantySerial {
  @PrimaryGeneratedColumn()
  id: number;

  /** Luôn lưu chữ in hoa, không khoảng trắng */
  @Index('shop_warranty_serials_serial_key', { unique: true })
  @Column({ length: 100 })
  serial: string;

  @Index('shop_warranty_serials_order_id_idx')
  @Column()
  order_id: number;

  @Column()
  order_detail_id: number;

  @Column()
  product_id: number;

  /** Chụp lại thời hạn bảo hành của sản phẩm lúc bán (sản phẩm đổi chính sách sau đó không ảnh hưởng) */
  @Column({ default: 12 })
  warranty_months: number;

  /** Ngày bắt đầu bảo hành = ngày giao hàng thành công; null khi đơn chưa giao */
  @Column({ type: 'datetime', precision: 3, nullable: true })
  start_date: Date | null;

  @Column({ type: 'datetime', precision: 3, nullable: true })
  end_date: Date | null;

  @CreateDateColumn({ type: 'datetime', precision: 3, default: () => 'CURRENT_TIMESTAMP(3)' })
  created_at: Date;

  @UpdateDateColumn({
    type: 'datetime',
    precision: 3,
    default: () => 'CURRENT_TIMESTAMP(3)',
    onUpdate: 'CURRENT_TIMESTAMP(3)',
  })
  updated_at: Date;

  @ManyToOne(() => OrderDetail, (d) => d.serials, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_detail_id' })
  detail: OrderDetail;

  @ManyToOne(() => Product, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'product_id' })
  product: Product;
}
