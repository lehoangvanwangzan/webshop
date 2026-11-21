import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { WishlistItem } from './wishlist-item.entity';

/** Danh sách yêu thích — mỗi khách dùng 1 danh sách mặc định (bảng Prisma, synchronize: false) */
@Entity({ name: 'shop_wishlists', synchronize: false })
export class Wishlist {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  customer_id: number;

  @Column({ length: 100, default: 'My Wishlist' })
  wishlist_name: string;

  @Column({ default: false })
  is_public: boolean;

  @Column({ type: 'varchar', length: 100, nullable: true })
  visibility_link: string | null;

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

  @OneToMany(() => WishlistItem, (i) => i.wishlist)
  items: WishlistItem[];
}
