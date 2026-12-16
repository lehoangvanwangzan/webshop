import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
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
import { SHOPEE_DESC_MAX, SHOPEE_DESC_MIN, SHOPEE_NAME_MAX } from '../shopee-mapper';

export class ShopeeAttributeChoiceDto {
  @Type(() => Number)
  @IsInt()
  attribute_id: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsInt({ each: true })
  value_ids?: number[];

  @IsOptional()
  @IsString()
  @MaxLength(255)
  text?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  unit?: string;
}

export class ShopeeBrandDto {
  @Type(() => Number)
  @IsInt()
  @Min(0)
  brand_id: number;

  @IsString()
  @MaxLength(255)
  original_brand_name: string;
}

export class ShopeePublishDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  category_id: number;

  @IsString()
  @MinLength(10, { message: 'Tên sản phẩm trên Shopee tối thiểu 10 ký tự' })
  @MaxLength(SHOPEE_NAME_MAX, { message: `Tên sản phẩm trên Shopee tối đa ${SHOPEE_NAME_MAX} ký tự` })
  item_name: string;

  @IsString()
  @MinLength(SHOPEE_DESC_MIN, { message: `Mô tả trên Shopee tối thiểu ${SHOPEE_DESC_MIN} ký tự` })
  @MaxLength(SHOPEE_DESC_MAX, { message: `Mô tả trên Shopee tối đa ${SHOPEE_DESC_MAX} ký tự` })
  description: string;

  /** Giá niêm yết (VNĐ) */
  @Type(() => Number)
  @IsNumber()
  @Min(1000, { message: 'Giá trên Shopee tối thiểu 1.000đ' })
  price: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  stock: number;

  /** kg */
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  @Max(300)
  weight: number;

  /** cm */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(300)
  length: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(300)
  width: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(300)
  height: number;

  @IsArray()
  @ArrayMinSize(1, { message: 'Chọn ít nhất 1 đơn vị vận chuyển' })
  @IsInt({ each: true })
  logistic_ids: number[];

  @ValidateNested()
  @Type(() => ShopeeBrandDto)
  brand: ShopeeBrandDto;

  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ShopeeAttributeChoiceDto)
  attributes: ShopeeAttributeChoiceDto[];

  /** NORMAL = hiển thị ngay, UNLIST = ẩn để kiểm tra trên Kênh Người Bán trước */
  @IsIn(['NORMAL', 'UNLIST'])
  item_status: 'NORMAL' | 'UNLIST';
}
