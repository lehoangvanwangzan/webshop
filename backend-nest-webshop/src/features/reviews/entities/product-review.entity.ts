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
import { Product } from '@features/products/entities/product.entity';
import { Customer } from '@features/customers/entities/customer.entity';
import { ReviewResponse } from './review-response.entity';

/**
 * Đánh giá sản phẩm (bảng do Prisma tạo, synchronize: false — chỉnh cấu trúc bằng SQL tay).
 * Mỗi khách 1 đánh giá / sản phẩm (unique key product_id + customer_id).
 */
@Entity({ name: 'shop_product_reviews', synchronize: false })
export class ProductReview {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  product_id: number;

  @Column()
  customer_id: number;

  /** Đơn hàng đã giao chứa sản phẩm này (căn cứ "đã mua hàng") */
  @Column({ type: 'int', nullable: true })
  order_id: number | null;

  /** 1–5 sao */
  @Column({ type: 'tinyint' })
  rating: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  title: string | null;

  @Column({ type: 'text', nullable: true })
  content: string | null;

  @Column({ default: 0 })
  helpful_count: number;

  @Column({ default: 0 })
  unhelpful_count: number;

  @Column({ default: false })
  verified_purchase: boolean;

  /** false = admin đã ẩn, không hiển thị & không tính vào điểm trung bình */
  @Column({ default: false })
  is_approved: boolean;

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

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @ManyToOne(() => Customer)
  @JoinColumn({ name: 'customer_id' })
  customer: Customer;

  @OneToMany(() => ReviewResponse, (r) => r.review)
  responses: ReviewResponse[];
}
