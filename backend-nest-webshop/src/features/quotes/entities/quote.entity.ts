import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { QuoteItem } from './quote-item.entity';

export type QuoteStatus = 'pending' | 'quoted' | 'ordered' | 'rejected';

/**
 * Yêu cầu báo giá (khách doanh nghiệp / dự án).
 * Bảng mới → dev do TypeORM tự tạo, môi trường khác chạy sql/2026-11-21-warranty-quotes.sql.
 */
@Entity('shop_quotes')
export class Quote {
  @PrimaryGeneratedColumn()
  id: number;

  /** VD: BG261121-K3F9QZ */
  @Index('shop_quotes_quote_number_key', { unique: true })
  @Column({ length: 30 })
  quote_number: string;

  /** Mã bí mật để xem báo giá qua link email (không cần đăng nhập) */
  @Index('shop_quotes_access_token_key', { unique: true })
  @Column({ length: 64 })
  access_token: string;

  /** null khi khách chưa đăng nhập lúc gửi yêu cầu */
  @Index('shop_quotes_customer_id_idx')
  @Column({ type: 'int', nullable: true })
  customer_id: number | null;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: QuoteStatus;

  @Column({ length: 150 })
  contact_name: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  company_name: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  tax_code: string | null;

  @Column({ length: 255 })
  email: string;

  @Column({ length: 20 })
  phone: string;

  /** Yêu cầu của khách: dự án, thời gian cần hàng... */
  @Column({ type: 'text', nullable: true })
  note: string | null;

  /** Ghi chú / điều khoản cửa hàng gửi kèm báo giá */
  @Column({ type: 'text', nullable: true })
  admin_note: string | null;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  subtotal: number;

  @Column({ type: 'date', nullable: true })
  valid_until: string | null;

  @Column({ type: 'datetime', precision: 3, nullable: true })
  quoted_at: Date | null;

  /** Đơn hàng tạo từ báo giá */
  @Column({ type: 'int', nullable: true })
  order_id: number | null;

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

  @OneToMany(() => QuoteItem, (i) => i.quote, { cascade: ['insert'] })
  items: QuoteItem[];
}
