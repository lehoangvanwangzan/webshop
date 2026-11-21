import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, EntityManager, Repository } from 'typeorm';
import { PaginatedResponse } from '@shared/types/pagination.type';
import { Coupon } from './entities/coupon.entity';
import { CouponRedemption } from './entities/coupon-redemption.entity';
import {
  CreateCouponDto,
  UpdateCouponDto,
  QueryCouponsDto,
} from './dto/coupon.dto';

export interface AppliedCoupon {
  coupon: Coupon;
  discount: number;
}

const formatVnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')}đ`;

/** VD: "Giảm 10% (tối đa 200.000đ) cho đơn từ 1.000.000đ" */
export const describeCoupon = (c: Coupon) => {
  const value =
    c.discount_type === 'percentage'
      ? `Giảm ${c.discount_value}%${c.max_discount_amount ? ` (tối đa ${formatVnd(c.max_discount_amount)})` : ''}`
      : `Giảm ${formatVnd(c.discount_value)}`;
  return c.min_purchase_amount
    ? `${value} cho đơn từ ${formatVnd(c.min_purchase_amount)}`
    : value;
};

@Injectable()
export class CouponsService {
  constructor(
    @InjectRepository(Coupon)
    private readonly couponRepo: Repository<Coupon>,
  ) {}

  /* ─── Áp mã khi đặt hàng ─── */

  /**
   * Kiểm tra mã & tính số tiền giảm trên tạm tính (chưa gồm phí ship).
   * Truyền manager để khoá dòng mã khi tạo đơn (tránh 2 đơn cùng lúc vượt số lượt).
   */
  async apply(
    code: string,
    subtotal: number,
    manager?: EntityManager,
  ): Promise<AppliedCoupon> {
    const normalized = code.trim().toUpperCase();
    const qb = (manager ? manager.getRepository(Coupon) : this.couponRepo)
      .createQueryBuilder('c')
      .where('c.coupon_code = :code', { code: normalized });
    if (manager) qb.setLock('pessimistic_write');
    const coupon = await qb.getOne();

    if (!coupon || !coupon.is_active)
      throw new BadRequestException(
        'Mã giảm giá không tồn tại hoặc đã ngừng áp dụng',
      );
    const now = new Date();
    if (coupon.validity_start && coupon.validity_start > now) {
      throw new BadRequestException(
        `Mã giảm giá chỉ áp dụng từ ${coupon.validity_start.toLocaleDateString('vi-VN')}`,
      );
    }
    if (coupon.validity_end && coupon.validity_end < now)
      throw new BadRequestException('Mã giảm giá đã hết hạn');
    if (
      coupon.max_usage_count != null &&
      coupon.current_usage_count >= coupon.max_usage_count
    ) {
      throw new BadRequestException('Mã giảm giá đã hết lượt sử dụng');
    }
    if (coupon.min_purchase_amount && subtotal < coupon.min_purchase_amount) {
      throw new BadRequestException(
        `Đơn hàng cần tối thiểu ${formatVnd(coupon.min_purchase_amount)} để dùng mã này (còn thiếu ${formatVnd(coupon.min_purchase_amount - subtotal)})`,
      );
    }

    let discount =
      coupon.discount_type === 'percentage'
        ? (subtotal * coupon.discount_value) / 100
        : coupon.discount_value;
    if (coupon.discount_type === 'percentage' && coupon.max_discount_amount) {
      discount = Math.min(discount, coupon.max_discount_amount);
    }
    discount = Math.min(Math.round(discount), subtotal);

    return { coupon, discount };
  }

  /** Ghi nhận lượt dùng (chạy trong transaction tạo đơn, sau khi apply() đã khoá dòng mã) */
  async redeem(
    manager: EntityManager,
    data: {
      couponId: number;
      orderId: number;
      customerId: number;
      discount: number;
    },
  ) {
    await manager
      .getRepository(Coupon)
      .increment({ id: data.couponId }, 'current_usage_count', 1);
    await manager.getRepository(CouponRedemption).insert({
      coupon_id: data.couponId,
      order_id: data.orderId,
      customer_id: data.customerId,
      discount_amount: data.discount,
    });
  }

  /** Đơn bị huỷ → trả lại lượt dùng mã */
  async releaseForOrder(manager: EntityManager, orderId: number) {
    const redemptions = await manager
      .getRepository(CouponRedemption)
      .find({ where: { order_id: orderId } });
    for (const r of redemptions) {
      await manager
        .getRepository(Coupon)
        .createQueryBuilder()
        .update()
        .set({
          current_usage_count: () => 'GREATEST(current_usage_count - 1, 0)',
        })
        .where('id = :id', { id: r.coupon_id })
        .execute();
    }
    if (redemptions.length)
      await manager
        .getRepository(CouponRedemption)
        .delete({ order_id: orderId });
  }

  /* ─── Admin ─── */

  async findAll(
    query: QueryCouponsDto,
  ): Promise<PaginatedResponse<Coupon & { description: string }>> {
    const { page = 1, limit = 20, search, status } = query;
    const qb = this.couponRepo.createQueryBuilder('c');

    if (search)
      qb.andWhere('c.coupon_code LIKE :s', {
        s: `%${search.trim().toUpperCase()}%`,
      });
    if (status === 'inactive') qb.andWhere('c.is_active = 0');
    if (status === 'active') {
      qb.andWhere('c.is_active = 1')
        .andWhere('(c.validity_end IS NULL OR c.validity_end >= NOW(3))')
        .andWhere(
          '(c.max_usage_count IS NULL OR c.current_usage_count < c.max_usage_count)',
        );
    }
    if (status === 'expired') {
      qb.andWhere(
        new Brackets((w) =>
          w
            .where('c.validity_end < NOW(3)')
            .orWhere(
              '(c.max_usage_count IS NOT NULL AND c.current_usage_count >= c.max_usage_count)',
            ),
        ),
      );
    }

    const [rows, total] = await qb
      .orderBy('c.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      items: rows.map((c) => ({ ...c, description: describeCoupon(c) })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async create(dto: CreateCouponDto) {
    this.validateRules(dto);
    if (
      await this.couponRepo.exists({ where: { coupon_code: dto.coupon_code } })
    ) {
      throw new ConflictException(`Mã "${dto.coupon_code}" đã tồn tại`);
    }
    const saved = await this.couponRepo.save(
      this.couponRepo.create(this.toEntity(dto)),
    );
    return { ...saved, description: describeCoupon(saved) };
  }

  async update(id: number, dto: UpdateCouponDto) {
    const coupon = await this.couponRepo.findOne({ where: { id } });
    if (!coupon)
      throw new NotFoundException(`Mã giảm giá #${id} không tồn tại`);

    if (dto.coupon_code && dto.coupon_code !== coupon.coupon_code) {
      if (coupon.current_usage_count > 0) {
        throw new BadRequestException('Không thể đổi mã đã có người sử dụng');
      }
      if (
        await this.couponRepo.exists({
          where: { coupon_code: dto.coupon_code },
        })
      ) {
        throw new ConflictException(`Mã "${dto.coupon_code}" đã tồn tại`);
      }
    }

    const merged = { ...coupon, ...this.toEntity(dto) };
    this.validateRules(merged);
    await this.couponRepo.update(id, this.toEntity(dto));
    const updated = await this.couponRepo.findOneByOrFail({ id });
    return { ...updated, description: describeCoupon(updated) };
  }

  /** Mã đã có đơn dùng thì chỉ được tắt, không xoá (giữ lịch sử đơn hàng) */
  async remove(id: number) {
    const coupon = await this.couponRepo.findOne({ where: { id } });
    if (!coupon)
      throw new NotFoundException(`Mã giảm giá #${id} không tồn tại`);
    const used = await this.couponRepo.manager
      .getRepository(CouponRedemption)
      .exists({ where: { coupon_id: id } });
    if (used) {
      throw new BadRequestException(
        'Mã đã được dùng trong đơn hàng — hãy tắt mã thay vì xoá',
      );
    }
    await this.couponRepo.delete(id);
    return { deleted: true };
  }

  /* ─── Helpers ─── */

  private toEntity(dto: UpdateCouponDto): Partial<Coupon> {
    const { validity_start, validity_end, ...rest } = dto;
    return {
      ...rest,
      ...(validity_start !== undefined && {
        validity_start: validity_start ? new Date(validity_start) : null,
      }),
      ...(validity_end !== undefined && {
        validity_end: validity_end ? new Date(validity_end) : null,
      }),
    };
  }

  private validateRules(c: {
    discount_type?: string;
    discount_value?: number;
    validity_start?: string | Date | null;
    validity_end?: string | Date | null;
  }) {
    if (
      c.discount_type === 'percentage' &&
      c.discount_value != null &&
      c.discount_value > 100
    ) {
      throw new BadRequestException('Giảm theo % không được vượt quá 100%');
    }
    if (
      c.validity_start &&
      c.validity_end &&
      new Date(c.validity_start) >= new Date(c.validity_end)
    ) {
      throw new BadRequestException('Ngày kết thúc phải sau ngày bắt đầu');
    }
  }
}
