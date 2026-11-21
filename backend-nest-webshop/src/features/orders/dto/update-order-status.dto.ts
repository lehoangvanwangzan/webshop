import { IsIn, IsInt, IsOptional, IsString, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';
import { ORDER_STATUSES } from '../orders.constants';
import type { OrderStatus } from '../entities/order.entity';

export class UpdateOrderStatusDto {
  @IsIn(ORDER_STATUSES)
  status: OrderStatus;

  /** Bắt buộc khi chuyển sang "shipped" */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  shipping_provider_id?: number;

  /** Mã vận đơn của hãng vận chuyển (shop tự giao thì để trống) */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  tracking_number?: string;
}
