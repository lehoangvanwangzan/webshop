import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class QuoteItemDto {
  @Type(() => Number)
  @IsInt()
  product_id: number;

  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'Số lượng tối thiểu là 1' })
  @Max(100000)
  quantity: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  note?: string;
}

export class CreateQuoteDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'Danh sách báo giá đang trống' })
  @ArrayMaxSize(50, { message: 'Tối đa 50 sản phẩm mỗi yêu cầu' })
  @ValidateNested({ each: true })
  @Type(() => QuoteItemDto)
  items: QuoteItemDto[];

  @Transform(trim)
  @IsNotEmpty({ message: 'Vui lòng nhập họ tên' })
  @MaxLength(150)
  contact_name: string;

  @Transform(trim)
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @MaxLength(255)
  email: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/[\s.]/g, '') : value,
  )
  @Matches(/^(\+?84|0)\d{9,10}$/, { message: 'Số điện thoại không hợp lệ' })
  phone: string;

  @IsOptional()
  @Transform(trim)
  @MaxLength(255)
  company_name?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/\s/g, '') : value,
  )
  @Matches(/^(\d{10}(-\d{3})?)?$/, {
    message: 'Mã số thuế gồm 10 hoặc 13 chữ số (VD: 0101234567-001)',
  })
  tax_code?: string;

  @IsOptional()
  @Transform(trim)
  @MaxLength(2000)
  note?: string;
}

export class QuotePriceDto {
  @Type(() => Number)
  @IsInt()
  item_id: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unit_price: number;
}

export class SendQuoteDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuotePriceDto)
  prices: QuotePriceDto[];

  @IsDateString({}, { message: 'Ngày hiệu lực không hợp lệ' })
  valid_until: string;

  @IsOptional()
  @MaxLength(2000)
  admin_note?: string;
}

export class QueryQuotesDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @IsIn(['pending', 'quoted', 'ordered', 'rejected'])
  status?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
