import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import type {
  ItemCondition,
  RefundMethod,
  ReturnStatus,
} from '../entities/return.entity';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class ReturnItemDto {
  @Type(() => Number)
  @IsInt()
  order_item_id: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity: number;

  @IsOptional()
  @IsIn(['new', 'used', 'damaged'])
  condition?: ItemCondition;
}

export class CreateReturnDto {
  @Type(() => Number)
  @IsInt()
  order_id: number;

  @Type(() => Number)
  @IsInt()
  return_reason_id: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Vui lòng chọn ít nhất 1 sản phẩm' })
  @ValidateNested({ each: true })
  @Type(() => ReturnItemDto)
  items: ReturnItemDto[];
}

export class QueryReturnsDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 20;

  @IsOptional()
  @IsIn(['pending', 'approved', 'rejected', 'received', 'refunded'])
  status?: ReturnStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  order_id?: number;
}

export class RejectReturnDto {
  @Transform(trim)
  @IsString()
  @MinLength(3, { message: 'Vui lòng nhập lý do từ chối' })
  @MaxLength(500)
  reason: string;
}

export class RefundReturnDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  refund_amount: number;

  @IsIn(['original_payment', 'store_credit', 'bank_transfer'])
  refund_method: RefundMethod;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  transaction_id?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  notes?: string;
}
