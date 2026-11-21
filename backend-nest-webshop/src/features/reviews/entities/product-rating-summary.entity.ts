import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  UpdateDateColumn,
  OneToOne,
  JoinColumn,
} from 'typeorm';
import { Product } from '@features/products/entities/product.entity';
import { decimalTransformer } from '@shared/utils/decimal.transformer';

/** Điểm đánh giá tổng hợp theo sản phẩm — tính lại mỗi khi có đánh giá thay đổi (synchronize: false) */
@Entity({ name: 'shop_product_rating_summary', synchronize: false })
export class ProductRatingSummary {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  product_id: number;

  @Column({
    type: 'decimal',
    precision: 3,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  average_rating: number;

  @Column({ default: 0 })
  total_reviews: number;

  @Column({ default: 0 })
  rating_5_count: number;

  @Column({ default: 0 })
  rating_4_count: number;

  @Column({ default: 0 })
  rating_3_count: number;

  @Column({ default: 0 })
  rating_2_count: number;

  @Column({ default: 0 })
  rating_1_count: number;

  @UpdateDateColumn({
    type: 'datetime',
    precision: 3,
    default: () => 'CURRENT_TIMESTAMP(3)',
    onUpdate: 'CURRENT_TIMESTAMP(3)',
  })
  updated_at: Date;

  @OneToOne(() => Product, (p) => p.rating_summary)
  @JoinColumn({ name: 'product_id' })
  product: Product;
}
