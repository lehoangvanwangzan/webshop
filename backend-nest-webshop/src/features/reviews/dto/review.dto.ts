import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  IsIn,
  IsBoolean,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateReviewDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  title?: string;

  @Transform(trim)
  @IsString()
  @MinLength(10, { message: 'Nội dung đánh giá tối thiểu 10 ký tự' })
  @MaxLength(2000)
  content: string;
}

export class QueryReviewsDto {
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
  limit?: number = 10;

  /** Lọc theo số sao */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number;
}

export class AdminQueryReviewsDto extends QueryReviewsDto {
  /** visible = đang hiển thị, hidden = đã ẩn */
  @IsOptional()
  @IsIn(['visible', 'hidden'])
  status?: 'visible' | 'hidden';

  /** Tìm theo tên sản phẩm / tên khách / nội dung */
  @IsOptional()
  @IsString()
  search?: string;
}

export class SetReviewVisibilityDto {
  @IsBoolean()
  is_approved: boolean;
}

export class ReplyReviewDto {
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(2000)
  response_text: string;
}
