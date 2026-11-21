import { IsString, IsOptional, IsIn, MinLength, MaxLength, Matches, IsEmail, ValidateNested } from 'class-validator';
import { Transform, Type } from 'class-transformer';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class InvoiceInfoDto {
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: 'Vui lòng nhập tên công ty' })
  @MaxLength(255)
  company_name: string;

  /** MST doanh nghiệp: 10 số, chi nhánh: 10 số + "-" + 3 số */
  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/\s/g, '') : value))
  @Matches(/^\d{10}(-\d{3})?$/, { message: 'Mã số thuế gồm 10 chữ số (chi nhánh: 10 số-3 số)' })
  tax_code: string;

  @Transform(trim)
  @IsString()
  @MinLength(5, { message: 'Vui lòng nhập địa chỉ xuất hoá đơn' })
  @MaxLength(500)
  company_address: string;

  @Transform(trim)
  @IsEmail({}, { message: 'Email nhận hoá đơn không hợp lệ' })
  email: string;
}

export class CreateOrderDto {
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: 'Họ tên người nhận tối thiểu 2 ký tự' })
  @MaxLength(100)
  full_name: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/[\s.-]/g, '') : value))
  @Matches(/^(0|\+84)\d{9,10}$/, { message: 'Số điện thoại không hợp lệ' })
  phone: string;

  @Transform(trim)
  @IsString()
  @MinLength(5, { message: 'Địa chỉ quá ngắn' })
  @MaxLength(255)
  address: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  ward?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  district?: string;

  @Transform(trim)
  @IsString()
  @MinLength(2, { message: 'Vui lòng nhập Tỉnh/Thành phố' })
  @MaxLength(100)
  city: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(50)
  coupon_code?: string;

  /** Thông tin xuất hoá đơn VAT (doanh nghiệp) — không gửi nếu không cần hoá đơn */
  @IsOptional()
  @ValidateNested()
  @Type(() => InvoiceInfoDto)
  invoice?: InvoiceInfoDto;

  /** Đặt hàng theo báo giá: dùng sản phẩm & đơn giá trong báo giá thay cho giỏ hàng */
  @IsOptional()
  @Matches(/^[a-f0-9]{48}$/, { message: 'Mã báo giá không hợp lệ' })
  quote_token?: string;

  @IsIn(['cod', 'vnpay'], { message: 'Phương thức thanh toán không hợp lệ' })
  payment_method: string;
}
