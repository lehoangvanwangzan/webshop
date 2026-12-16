import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '@features/auth/guards/jwt-auth.guard';
import { RolesGuard } from '@shared/guards/roles.guard';
import { Roles } from '@shared/decorators/roles.decorator';
import { ShopeeService } from './shopee.service';
import { ShopeePublishDto } from './dto/shopee.dto';

/** Quản trị: kết nối shop và đăng sản phẩm lên Shopee */
@Controller('admin/shopee')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class ShopeeAdminController {
  constructor(private readonly shopee: ShopeeService) {}

  @Get('status')
  status() {
    return this.shopee.status();
  }

  @Get('auth-url')
  authUrl() {
    return this.shopee.authUrl();
  }

  @Delete('connection')
  disconnect() {
    return this.shopee.disconnect();
  }

  @Get('categories')
  categories(@Query('refresh') refresh?: string) {
    return this.shopee.categories(refresh === '1' || refresh === 'true');
  }

  @Get('categories/:id/attributes')
  attributes(@Param('id', ParseIntPipe) id: number) {
    return this.shopee.attributes(id);
  }

  @Get('categories/:id/brands')
  brands(@Param('id', ParseIntPipe) id: number) {
    return this.shopee.brands(id);
  }

  @Get('logistics')
  logistics() {
    return this.shopee.logistics();
  }

  @Get('products/:id')
  draft(@Param('id', ParseIntPipe) id: number) {
    return this.shopee.draft(id);
  }

  @Post('products/:id/publish')
  @HttpCode(HttpStatus.OK)
  publish(@Param('id', ParseIntPipe) id: number, @Body() dto: ShopeePublishDto) {
    return this.shopee.publish(id, dto);
  }
}

/** Shopee chuyển hướng trình duyệt về đây sau khi chủ shop cấp quyền (không có JWT, xác thực bằng `state`) */
@Controller('shopee')
export class ShopeeCallbackController {
  constructor(private readonly shopee: ShopeeService) {}

  @Get('callback')
  async callback(
    @Query('code') code: string | undefined,
    @Query('shop_id') shopId: string | undefined,
    @Query('state') state: string | undefined,
    @Res() res: Response,
  ) {
    const to = await this.shopee.handleCallback({ code, shop_id: shopId, state });
    res.redirect(to);
  }
}
