import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CrawlerSourceQueryDto {
  @IsString()
  @MaxLength(50)
  source: string;

  /** true = bỏ qua bộ nhớ đệm, đọc lại sitemap */
  @IsOptional()
  @IsIn(['1', 'true'])
  refresh?: string;
}

export class CrawlerPreviewDto {
  @IsString()
  @MaxLength(50)
  source: string;

  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(500)
  url: string;
}

/** Lấy ảnh đại diện cho các dòng đang hiển thị (tối đa 30 URL/lần) */
export class CrawlerThumbnailsDto {
  @IsString()
  @MaxLength(50)
  source: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @IsUrl({ protocols: ['https'], require_protocol: true }, { each: true })
  @MaxLength(500, { each: true })
  urls: string[];
}

export class CrawlerImportDto extends CrawlerPreviewDto {
  @Type(() => Number)
  @IsInt()
  category_id: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  child_category_id?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  brand_id?: number | null;

  /** Trang hãng không có giá → mặc định 0, quản trị nhập sau */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  price?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  stock?: number;

  /** Mặc định 0 (ẩn) để quản trị kiểm tra và nhập giá trước khi bán */
  @IsOptional()
  @Type(() => Number)
  @IsIn([0, 1])
  is_active?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(120)
  warranty_months?: number;

  /** Sản phẩm trùng SKU: true = cập nhật tên/mô tả/thông số, false = bỏ qua */
  @IsOptional()
  @IsBoolean()
  update_existing?: boolean;

  @IsOptional()
  @IsBoolean()
  download_images?: boolean;
}
