import { BadRequestException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { CouponsService, describeCoupon } from './coupons.service';
import { Coupon } from './entities/coupon.entity';

const DAY = 86_400_000;

const coupon = (overrides: Partial<Coupon> = {}): Coupon => ({
  id: 1,
  coupon_code: 'SALE10',
  campaign_id: null,
  discount_type: 'percentage',
  discount_value: 10,
  max_discount_amount: null,
  min_purchase_amount: null,
  max_usage_count: null,
  current_usage_count: 0,
  validity_start: null,
  validity_end: null,
  is_active: true,
  created_at: new Date(),
  updated_at: new Date(),
  ...overrides,
});

/** Repository giả: createQueryBuilder().where().getOne() trả về mã được truyền vào */
const serviceWith = (found: Coupon | null) => {
  const qb = {
    where: jest.fn().mockReturnThis(),
    setLock: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(found),
  };
  const repo = {
    createQueryBuilder: jest.fn(() => qb),
  } as unknown as Repository<Coupon>;
  return { service: new CouponsService(repo), qb };
};

describe('CouponsService.apply', () => {
  it('giảm theo % trên tạm tính, làm tròn về đồng', async () => {
    const { service } = serviceWith(coupon({ discount_value: 10 }));
    await expect(service.apply('sale10', 1_111_111)).resolves.toMatchObject({
      discount: 111_111,
    });
  });

  it('chuẩn hoá mã: bỏ khoảng trắng, chuyển chữ hoa', async () => {
    const { service, qb } = serviceWith(coupon());
    await service.apply('  sale10 ', 500_000);
    expect(qb.where).toHaveBeenCalledWith('c.coupon_code = :code', {
      code: 'SALE10',
    });
  });

  it('giảm theo % không vượt quá mức giảm tối đa', async () => {
    const { service } = serviceWith(
      coupon({ discount_value: 50, max_discount_amount: 200_000 }),
    );
    await expect(service.apply('SALE10', 10_000_000)).resolves.toMatchObject({
      discount: 200_000,
    });
  });

  it('giảm số tiền cố định không vượt quá giá trị đơn', async () => {
    const { service } = serviceWith(
      coupon({ discount_type: 'fixed_amount', discount_value: 500_000 }),
    );
    await expect(service.apply('SALE10', 300_000)).resolves.toMatchObject({
      discount: 300_000,
    });
  });

  it.each([
    ['không tồn tại', null, /không tồn tại/],
    ['đã tắt', coupon({ is_active: false }), /không tồn tại hoặc đã ngừng/],
    [
      'chưa tới ngày bắt đầu',
      coupon({ validity_start: new Date(Date.now() + DAY) }),
      /chỉ áp dụng từ/,
    ],
    [
      'đã hết hạn',
      coupon({ validity_end: new Date(Date.now() - DAY) }),
      /hết hạn/,
    ],
    [
      'đã hết lượt',
      coupon({ max_usage_count: 5, current_usage_count: 5 }),
      /hết lượt/,
    ],
    [
      'đơn chưa đủ giá trị tối thiểu',
      coupon({ min_purchase_amount: 1_000_000 }),
      /tối thiểu/,
    ],
  ])('báo lỗi khi mã %s', async (_label, found, message) => {
    const { service } = serviceWith(found);
    const promise = service.apply('SALE10', 500_000);
    await expect(promise).rejects.toBeInstanceOf(BadRequestException);
    await expect(promise).rejects.toThrow(message);
  });

  it('khoá dòng mã khi chạy trong transaction tạo đơn (chống dùng vượt lượt)', async () => {
    const { service, qb } = serviceWith(coupon());
    // manager của transaction trả về cùng query builder giả
    const manager = { getRepository: () => ({ createQueryBuilder: () => qb }) };
    await service.apply('SALE10', 500_000, manager as never);
    expect(qb.setLock).toHaveBeenCalledWith('pessimistic_write');
  });
});

describe('describeCoupon', () => {
  it('mô tả đầy đủ điều kiện để hiển thị cho khách', () => {
    expect(
      describeCoupon(
        coupon({
          discount_value: 10,
          max_discount_amount: 200_000,
          min_purchase_amount: 1_000_000,
        }),
      ),
    ).toBe('Giảm 10% (tối đa 200.000đ) cho đơn từ 1.000.000đ');
    expect(
      describeCoupon(
        coupon({ discount_type: 'fixed_amount', discount_value: 50_000 }),
      ),
    ).toBe('Giảm 50.000đ');
  });
});
