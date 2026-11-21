import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  OneToOne,
  JoinColumn,
} from 'typeorm';
import { Category } from '@features/categories/entities/category.entity';
import { ChildCategory } from '@features/categories/entities/child-category.entity';
import { Brand } from '@features/brands/entities/brand.entity';
import { ProductImage } from './product-image.entity';
import { decimalTransformer } from '@shared/utils/decimal.transformer';
import { ProductRatingSummary } from '@features/reviews/entities/product-rating-summary.entity';

export interface ProductSpec {
  name: string;
  value: string;
}

@Entity('shop_products')
export class Product {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 255 })
  name: string;

  @Column({ unique: true, length: 120 })
  slug: string;

  @Column({ unique: true, length: 100 })
  sku: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  short_description: string;

  @Column({ type: 'longtext', nullable: true })
  description: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, transformer: decimalTransformer })
  price: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true, transformer: decimalTransformer })
  discount_price: number;

  @Column({ default: 0 })
  stock: number;

  @Column({ 
    type: 'int', 
    default: 1 
  })
  is_active: number;

  @Column({ default: false })
  is_featured: boolean;

  @Column()
  category_id: number;

  /** Danh mục con (shop_child_categories) — tuỳ chọn, dùng cho bộ lọc menu */
  @Column({ type: 'int', nullable: true })
  child_category_id: number | null;

  @Column({ nullable: true })
  brand_id: number;

  /** Thông số kỹ thuật dạng [{ name, value }] — dùng cho trang chi tiết & so sánh */
  @Column({ type: 'json', nullable: true })
  specs: ProductSpec[] | null;

  /** Thời hạn bảo hành (tháng) — dùng khi kích hoạt bảo hành theo serial */
  @Column({ type: 'int', default: 12 })
  warranty_months: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Category)
  @JoinColumn({ name: 'category_id' })
  category: Category;

  @ManyToOne(() => ChildCategory, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'child_category_id' })
  child_category: ChildCategory | null;

  @ManyToOne(() => Brand, { nullable: true })
  @JoinColumn({ name: 'brand_id' })
  brand: Brand;

  @OneToMany(() => ProductImage, (img) => img.product, { cascade: true, eager: false })
  images: ProductImage[];

  /** Điểm đánh giá tổng hợp (bảng shop_product_rating_summary giữ khoá ngoại) */
  @OneToOne(() => ProductRatingSummary, (s) => s.product)
  rating_summary: ProductRatingSummary | null;
}
