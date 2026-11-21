import { IsOptional, IsString, IsNumber, IsIn, Min } from 'class-validator';
import { Type } from 'class-transformer';

export const PRODUCT_SORTS = ['newest', 'price_asc', 'price_desc', 'name_asc', 'featured'] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

export class QueryProductsDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsIn([0, 1, 2])
  is_active?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsIn([0, 1])
  is_featured?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  category_id?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  child_category_id?: number;

  /** Slug danh mục cha hoặc danh mục con (dùng cho link từ menu) */
  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  brand_id?: number;

  /** Slug thương hiệu */
  @IsOptional()
  @IsString()
  brand?: string;

  /** Lọc theo giá bán thực tế (đã tính discount_price) */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  min_price?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  max_price?: number;

  /** 1 = chỉ lấy sản phẩm còn hàng */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsIn([0, 1])
  in_stock?: number;

  @IsOptional()
  @IsIn(PRODUCT_SORTS)
  sort?: ProductSort = 'newest';
}
