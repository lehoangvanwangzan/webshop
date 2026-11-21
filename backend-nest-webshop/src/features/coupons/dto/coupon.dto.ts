import {
  IsString,
  IsIn,
  IsNumber,
  IsInt,
  IsOptional,
  IsBoolean,
  IsDateString,
  Min,
  Max,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { PartialType } from '@nestjs/mapped-types';
import type { DiscountType } from '../entities/coupon.entity';

const toUpperCode = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

export class CreateCouponDto {
  @Transform(toUpperCode)
  @IsString()
  @MinLength(3, { message: 'Mã giảm giá tối thiểu 3 ký tự' })
  @MaxLength(50)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Mã chỉ gồm chữ không dấu, số, "-" và "_"',
  })
  coupon_code: string;

  @IsIn(['percentage', 'fixed_amount'])
  discount_type: DiscountType;

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  discount_value: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  max_discount_amount?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  min_purchase_amount?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  max_usage_count?: number | null;

  @IsOptional()
  @IsDateString()
  validity_start?: string | null;

  @IsOptional()
  @IsDateString()
  validity_end?: string | null;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateCouponDto extends PartialType(CreateCouponDto) {}

export class QueryCouponsDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  search?: string;

  /** active = đang dùng được, inactive = đã tắt, expired = hết hạn / hết lượt */
  @IsOptional()
  @IsIn(['active', 'inactive', 'expired'])
  status?: 'active' | 'inactive' | 'expired';
}
