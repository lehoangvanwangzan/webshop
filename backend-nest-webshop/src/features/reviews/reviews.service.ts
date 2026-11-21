import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository, SelectQueryBuilder } from 'typeorm';
import { PaginatedResponse } from '@shared/types/pagination.type';
import { Product } from '@features/products/entities/product.entity';
import { Order } from '@features/orders/entities/order.entity';
import { CustomersService } from '@features/customers/customers.service';
import { ProductReview } from './entities/product-review.entity';
import { ReviewResponse } from './entities/review-response.entity';
import { ProductRatingSummary } from './entities/product-rating-summary.entity';
import {
  CreateReviewDto,
  QueryReviewsDto,
  AdminQueryReviewsDto,
} from './dto/review.dto';

const EMPTY_SUMMARY = {
  average_rating: 0,
  total_reviews: 0,
  rating_5_count: 0,
  rating_4_count: 0,
  rating_3_count: 0,
  rating_2_count: 0,
  rating_1_count: 0,
};

@Injectable()
export class ReviewsService {
  constructor(
    @InjectRepository(ProductReview)
    private readonly reviewRepo: Repository<ProductReview>,
    @InjectRepository(ReviewResponse)
    private readonly responseRepo: Repository<ReviewResponse>,
    @InjectRepository(ProductRatingSummary)
    private readonly summaryRepo: Repository<ProductRatingSummary>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    private readonly customersService: CustomersService,
  ) {}

  /* ─── Công khai ─── */

  async findForProduct(productId: number, query: QueryReviewsDto) {
    const { page = 1, limit = 10, rating } = query;
    const qb = this.baseQuery()
      .where('r.product_id = :productId', { productId })
      .andWhere('r.is_approved = 1');
    if (rating) qb.andWhere('r.rating = :rating', { rating });

    const [rows, total] = await qb
      .orderBy('r.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const summary = await this.summaryRepo.findOne({
      where: { product_id: productId },
    });
    const result: PaginatedResponse<
      ReturnType<ReviewsService['toResponse']>
    > & {
      summary: typeof EMPTY_SUMMARY;
    } = {
      summary: summary ? this.pickSummary(summary) : EMPTY_SUMMARY,
      items: rows.map((r) => this.toResponse(r)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
    return result;
  }

  /* ─── Khách hàng ─── */

  /** Khách đã mua & nhận sản phẩm chưa, đã đánh giá chưa — để hiện nút "Viết đánh giá" */
  async getMyStatus(userId: number, productId: number) {
    const customer = await this.customersService.findOrCreateByUserId(userId);
    const [review, orderId] = await Promise.all([
      this.baseQuery()
        .where('r.product_id = :productId AND r.customer_id = :cid', {
          productId,
          cid: customer.id,
        })
        .getOne(),
      this.findDeliveredOrderId(customer.id, productId),
    ]);
    return {
      can_review: !!orderId,
      reason: orderId
        ? null
        : 'Bạn cần mua và nhận sản phẩm này để viết đánh giá',
      review: review ? this.toResponse(review) : null,
    };
  }

  /** Tạo mới hoặc sửa đánh giá của chính mình (mỗi khách 1 đánh giá / sản phẩm) */
  async upsert(userId: number, productId: number, dto: CreateReviewDto) {
    if (!(await this.productRepo.exists({ where: { id: productId } }))) {
      throw new NotFoundException(`Sản phẩm #${productId} không tồn tại`);
    }
    const customer = await this.customersService.findOrCreateByUserId(userId);
    const orderId = await this.findDeliveredOrderId(customer.id, productId);
    if (!orderId)
      throw new ForbiddenException(
        'Bạn cần mua và nhận sản phẩm này để viết đánh giá',
      );

    const existing = await this.reviewRepo.findOne({
      where: { product_id: productId, customer_id: customer.id },
    });
    const data = {
      rating: dto.rating,
      title: dto.title || null,
      content: dto.content,
      order_id: orderId,
      verified_purchase: true,
    };
    let reviewId: number;
    if (existing) {
      // Sửa đánh giá không tự hiện lại nếu admin đã ẩn
      await this.reviewRepo.update(existing.id, data);
      reviewId = existing.id;
    } else {
      const saved = await this.reviewRepo.save(
        this.reviewRepo.create({
          ...data,
          product_id: productId,
          customer_id: customer.id,
          is_approved: true,
        }),
      );
      reviewId = saved.id;
    }

    await this.recalcSummary(productId);
    return this.toResponse(
      await this.baseQuery()
        .where('r.id = :id', { id: reviewId })
        .getOneOrFail(),
    );
  }

  async removeOwn(userId: number, productId: number) {
    const customer = await this.customersService.findOrCreateByUserId(userId);
    const review = await this.reviewRepo.findOne({
      where: { product_id: productId, customer_id: customer.id },
    });
    if (!review) throw new NotFoundException('Bạn chưa đánh giá sản phẩm này');
    await this.reviewRepo.delete(review.id);
    await this.recalcSummary(productId);
    return { deleted: true };
  }

  /* ─── Admin ─── */

  async adminFindAll(query: AdminQueryReviewsDto) {
    const { page = 1, limit = 20, rating, status, search } = query;
    const qb = this.baseQuery().leftJoinAndSelect('r.product', 'p');
    if (rating) qb.andWhere('r.rating = :rating', { rating });
    if (status)
      qb.andWhere('r.is_approved = :approved', {
        approved: status === 'visible' ? 1 : 0,
      });
    if (search) {
      qb.andWhere(
        new Brackets((w) =>
          w
            .where('p.name LIKE :s', { s: `%${search}%` })
            .orWhere('u.full_name LIKE :s')
            .orWhere('r.content LIKE :s'),
        ),
      );
    }
    const [rows, total] = await qb
      .orderBy('r.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      items: rows.map((r) => ({
        ...this.toResponse(r),
        is_approved: r.is_approved,
        product: r.product ? { id: r.product.id, name: r.product.name } : null,
        customer_email: r.customer?.user?.email ?? null,
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async setVisibility(reviewId: number, isApproved: boolean) {
    const review = await this.findReviewOrFail(reviewId);
    await this.reviewRepo.update(reviewId, { is_approved: isApproved });
    await this.recalcSummary(review.product_id);
    return { id: reviewId, is_approved: isApproved };
  }

  /** Mỗi đánh giá có tối đa 1 phản hồi của shop — gửi lại sẽ ghi đè */
  async reply(reviewId: number, responderId: number, text: string) {
    await this.findReviewOrFail(reviewId);
    const existing = await this.responseRepo.findOne({
      where: { review_id: reviewId },
    });
    if (existing) {
      await this.responseRepo.update(existing.id, {
        response_text: text,
        responder_id: responderId,
        response_date: new Date(),
      });
    } else {
      await this.responseRepo.save(
        this.responseRepo.create({
          review_id: reviewId,
          responder_id: responderId,
          response_text: text,
        }),
      );
    }
    return this.toResponse(
      await this.baseQuery()
        .where('r.id = :id', { id: reviewId })
        .getOneOrFail(),
    );
  }

  async removeReply(reviewId: number) {
    await this.responseRepo.delete({ review_id: reviewId });
    return { deleted: true };
  }

  async adminRemove(reviewId: number) {
    const review = await this.findReviewOrFail(reviewId);
    await this.reviewRepo.delete(reviewId); // phản hồi xoá theo (ON DELETE CASCADE)
    await this.recalcSummary(review.product_id);
    return { deleted: true };
  }

  /** Xoá toàn bộ đánh giá của sản phẩm (dùng khi xoá sản phẩm) */
  async removeAllForProduct(productId: number) {
    await this.reviewRepo.delete({ product_id: productId });
    await this.summaryRepo.delete({ product_id: productId });
  }

  /* ─── Helpers ─── */

  private baseQuery(): SelectQueryBuilder<ProductReview> {
    return this.reviewRepo
      .createQueryBuilder('r')
      .leftJoinAndSelect('r.customer', 'c')
      .leftJoinAndSelect('c.user', 'u')
      .leftJoinAndSelect('r.responses', 'resp')
      .leftJoinAndSelect('resp.responder', 'responder');
  }

  private async findReviewOrFail(id: number) {
    const review = await this.reviewRepo.findOne({ where: { id } });
    if (!review) throw new NotFoundException(`Đánh giá #${id} không tồn tại`);
    return review;
  }

  /** Đơn đã giao gần nhất của khách có chứa sản phẩm */
  private async findDeliveredOrderId(
    customerId: number,
    productId: number,
  ): Promise<number | null> {
    const row = await this.orderRepo
      .createQueryBuilder('o')
      .innerJoin('o.details', 'd', 'd.product_id = :productId', { productId })
      .select('o.id', 'id')
      .where('o.customer_id = :customerId', { customerId })
      .andWhere("o.status = 'delivered'")
      .orderBy('o.created_at', 'DESC')
      .getRawOne<{ id: number }>();
    return row ? Number(row.id) : null;
  }

  /** Tính lại điểm trung bình & phân bố sao từ các đánh giá đang hiển thị */
  private async recalcSummary(productId: number) {
    const rows: { rating: number; count: string }[] = await this.reviewRepo
      .createQueryBuilder('r')
      .select('r.rating', 'rating')
      .addSelect('COUNT(*)', 'count')
      .where('r.product_id = :productId AND r.is_approved = 1', { productId })
      .groupBy('r.rating')
      .getRawMany();

    const counts = [0, 0, 0, 0, 0, 0];
    for (const r of rows) counts[Number(r.rating)] = Number(r.count);
    const total = counts.reduce((a, b) => a + b, 0);
    const avg = total
      ? counts.reduce((sum, c, star) => sum + c * star, 0) / total
      : 0;

    await this.summaryRepo.upsert(
      {
        product_id: productId,
        average_rating: Math.round(avg * 100) / 100,
        total_reviews: total,
        rating_5_count: counts[5],
        rating_4_count: counts[4],
        rating_3_count: counts[3],
        rating_2_count: counts[2],
        rating_1_count: counts[1],
        updated_at: new Date(),
      },
      ['product_id'],
    );
  }

  private pickSummary(s: ProductRatingSummary) {
    return {
      average_rating: Number(s.average_rating),
      total_reviews: s.total_reviews,
      rating_5_count: s.rating_5_count,
      rating_4_count: s.rating_4_count,
      rating_3_count: s.rating_3_count,
      rating_2_count: s.rating_2_count,
      rating_1_count: s.rating_1_count,
    };
  }

  private toResponse(r: ProductReview) {
    const response = r.responses?.[0];
    return {
      id: r.id,
      product_id: r.product_id,
      rating: r.rating,
      title: r.title,
      content: r.content,
      verified_purchase: r.verified_purchase,
      created_at: r.created_at,
      updated_at: r.updated_at,
      author: {
        name: r.customer?.user?.full_name ?? 'Khách hàng',
        avatar_url: r.customer?.user?.avatar_url ?? null,
      },
      response: response
        ? {
            text: response.response_text,
            date: response.response_date,
            responder: response.responder?.full_name ?? 'Cửa hàng',
          }
        : null,
    };
  }
}
