import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { CartService } from './cart.service';
import { GuestCartDto } from './dto/guest-cart.dto';

/** Giỏ hàng khách chưa đăng nhập — chỉ tính giá, không cần token, không ghi DB */
@Controller('cart/guest')
export class GuestCartController {
  constructor(private readonly cartService: CartService) {}

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  preview(@Body() dto: GuestCartDto) {
    return this.cartService.previewGuestCart(dto);
  }
}
