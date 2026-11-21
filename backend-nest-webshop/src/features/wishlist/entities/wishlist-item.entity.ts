import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Product } from '@features/products/entities/product.entity';
import { Wishlist } from './wishlist.entity';

/** Unique (wishlist_id, product_id) — synchronize: false như Wishlist */
@Entity({ name: 'shop_wishlist_items', synchronize: false })
export class WishlistItem {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  wishlist_id: number;

  @Column()
  product_id: number;

  @Column({ default: 0 })
  priority: number;

  @CreateDateColumn({
    type: 'datetime',
    precision: 3,
    default: () => 'CURRENT_TIMESTAMP(3)',
  })
  added_at: Date;

  @ManyToOne(() => Wishlist, (w) => w.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'wishlist_id' })
  wishlist: Wishlist;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;
}
