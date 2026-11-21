import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Product } from '@features/products/entities/product.entity';
import { Quote } from './quote.entity';

@Entity('shop_quote_items')
export class QuoteItem {
  @PrimaryGeneratedColumn()
  id: number;

  @Index('shop_quote_items_quote_id_idx')
  @Column()
  quote_id: number;

  @Column()
  product_id: number;

  @Column()
  quantity: number;

  /** Đơn giá cửa hàng báo — null khi chưa báo giá */
  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  unit_price: number | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  note: string | null;

  @ManyToOne(() => Quote, (q) => q.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'quote_id' })
  quote: Quote;

  @ManyToOne(() => Product, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'product_id' })
  product: Product;
}
