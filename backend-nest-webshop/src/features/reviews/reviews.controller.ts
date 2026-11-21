import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Put,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@features/auth/guards/jwt-auth.guard';
import { RolesGuard } from '@shared/guards/roles.guard';
import { Roles } from '@shared/decorators/roles.decorator';
import { User } from '@features/users/entities/user.entity';
import { ReviewsService } from './reviews.service';
import {
  CreateReviewDto,
  QueryReviewsDto,
  AdminQueryReviewsDto,
  SetReviewVisibilityDto,
  ReplyReviewDto,
} from './dto/review.dto';

type AuthRequest = { user: User };

/** Đánh giá theo sản phẩm — xem công khai, viết / sửa / xoá cần đăng nhập */
@Controller('products/:productId/reviews')
export class ProductReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get()
  findAll(
    @Param('productId', ParseIntPipe) productId: number,
    @Query() query: QueryReviewsDto,
  ) {
    return this.reviewsService.findForProduct(productId, query);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  myStatus(
    @Request() req: AuthRequest,
    @Param('productId', ParseIntPipe) productId: number,
  ) {
    return this.reviewsService.getMyStatus(req.user.id, productId);
  }

  @Put('me')
  @UseGuards(JwtAuthGuard)
  upsert(
    @Request() req: AuthRequest,
    @Param('productId', ParseIntPipe) productId: number,
    @Body() dto: CreateReviewDto,
  ) {
    return this.reviewsService.upsert(req.user.id, productId, dto);
  }

  @Delete('me')
  @UseGuards(JwtAuthGuard)
  remove(
    @Request() req: AuthRequest,
    @Param('productId', ParseIntPipe) productId: number,
  ) {
    return this.reviewsService.removeOwn(req.user.id, productId);
  }
}

@Controller('admin/reviews')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get()
  findAll(@Query() query: AdminQueryReviewsDto) {
    return this.reviewsService.adminFindAll(query);
  }

  @Patch(':id/visibility')
  setVisibility(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SetReviewVisibilityDto,
  ) {
    return this.reviewsService.setVisibility(id, dto.is_approved);
  }

  @Put(':id/response')
  reply(
    @Request() req: AuthRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReplyReviewDto,
  ) {
    return this.reviewsService.reply(id, req.user.id, dto.response_text);
  }

  @Delete(':id/response')
  removeReply(@Param('id', ParseIntPipe) id: number) {
    return this.reviewsService.removeReply(id);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.reviewsService.adminRemove(id);
  }
}
