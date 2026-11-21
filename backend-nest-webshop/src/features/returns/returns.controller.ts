import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@features/auth/guards/jwt-auth.guard';
import { RolesGuard } from '@shared/guards/roles.guard';
import { Roles } from '@shared/decorators/roles.decorator';
import { User } from '@features/users/entities/user.entity';
import { ReturnsService } from './returns.service';
import {
  CreateReturnDto,
  QueryReturnsDto,
  RejectReturnDto,
  RefundReturnDto,
} from './dto/return.dto';

type AuthRequest = { user: User };

/** Yêu cầu đổi trả của khách đang đăng nhập */
@Controller('returns')
@UseGuards(JwtAuthGuard)
export class ReturnsController {
  constructor(private readonly returnsService: ReturnsService) {}

  @Get('reasons')
  reasons() {
    return this.returnsService.findReasons();
  }

  /** ?order_id= → kèm hạn & điều kiện đổi trả của đơn */
  @Get()
  findMine(@Request() req: AuthRequest, @Query('order_id') orderId?: string) {
    return this.returnsService.findMine(
      req.user.id,
      orderId ? Number(orderId) : undefined,
    );
  }

  @Post()
  create(@Request() req: AuthRequest, @Body() dto: CreateReturnDto) {
    return this.returnsService.create(req.user.id, dto);
  }
}

@Controller('admin/returns')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminReturnsController {
  constructor(private readonly returnsService: ReturnsService) {}

  @Get()
  findAll(@Query() query: QueryReturnsDto) {
    return this.returnsService.adminFindAll(query);
  }

  @Patch(':id/approve')
  approve(@Param('id', ParseIntPipe) id: number) {
    return this.returnsService.approve(id);
  }

  @Patch(':id/reject')
  reject(@Param('id', ParseIntPipe) id: number, @Body() dto: RejectReturnDto) {
    return this.returnsService.reject(id, dto.reason);
  }

  @Patch(':id/receive')
  receive(@Param('id', ParseIntPipe) id: number) {
    return this.returnsService.receive(id);
  }

  @Patch(':id/refund')
  refund(@Param('id', ParseIntPipe) id: number, @Body() dto: RefundReturnDto) {
    return this.returnsService.refund(id, dto);
  }
}
