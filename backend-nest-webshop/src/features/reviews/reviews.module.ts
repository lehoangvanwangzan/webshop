import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RolesGuard } from '@shared/guards/roles.guard';
import { Product } from '@features/products/entities/product.entity';
import { Order } from '@features/orders/entities/order.entity';
import { CustomersModule } from '@features/customers/customers.module';
import { ProductReview } from './entities/product-review.entity';
import { ReviewResponse } from './entities/review-response.entity';
import { ProductRatingSummary } from './entities/product-rating-summary.entity';
import { ReviewsService } from './reviews.service';
import {
  ProductReviewsController,
  AdminReviewsController,
} from './reviews.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProductReview,
      ReviewResponse,
      ProductRatingSummary,
      Product,
      Order,
    ]),
    CustomersModule,
  ],
  controllers: [ProductReviewsController, AdminReviewsController],
  providers: [ReviewsService, RolesGuard],
  exports: [ReviewsService],
})
export class ReviewsModule {}
