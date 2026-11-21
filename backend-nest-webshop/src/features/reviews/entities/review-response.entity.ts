import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '@features/users/entities/user.entity';
import { ProductReview } from './product-review.entity';

/** Phản hồi của shop cho 1 đánh giá (synchronize: false như ProductReview) */
@Entity({ name: 'shop_review_responses', synchronize: false })
export class ReviewResponse {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  review_id: number;

  @Column()
  responder_id: number;

  @Column({ type: 'text' })
  response_text: string;

  @Column({
    type: 'datetime',
    precision: 3,
    default: () => 'CURRENT_TIMESTAMP(3)',
  })
  response_date: Date;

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

  @ManyToOne(() => ProductReview, (r) => r.responses, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'review_id' })
  review: ProductReview;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'responder_id' })
  responder: User;
}
