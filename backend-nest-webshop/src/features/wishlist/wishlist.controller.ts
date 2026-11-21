import {
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@features/auth/guards/jwt-auth.guard';
import { User } from '@features/users/entities/user.entity';
import { WishlistService } from './wishlist.service';

type AuthRequest = { user: User };

/** Sản phẩm yêu thích của user đang đăng nhập — thêm / xoá trả về danh sách id mới */
@Controller('wishlist')
@UseGuards(JwtAuthGuard)
export class WishlistController {
  constructor(private readonly wishlistService: WishlistService) {}

  @Get()
  getItems(@Request() req: AuthRequest) {
    return this.wishlistService.getItems(req.user.id);
  }

  @Get('ids')
  getIds(@Request() req: AuthRequest) {
    return this.wishlistService.getProductIds(req.user.id);
  }

  @Post(':productId')
  add(
    @Request() req: AuthRequest,
    @Param('productId', ParseIntPipe) productId: number,
  ) {
    return this.wishlistService.add(req.user.id, productId);
  }

  @Delete(':productId')
  remove(
    @Request() req: AuthRequest,
    @Param('productId', ParseIntPipe) productId: number,
  ) {
    return this.wishlistService.remove(req.user.id, productId);
  }
}
