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
import { IsOptional, MaxLength } from 'class-validator';
import { JwtAuthGuard } from '@features/auth/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '@features/auth/guards/optional-jwt-auth.guard';
import { RolesGuard } from '@shared/guards/roles.guard';
import { Roles } from '@shared/decorators/roles.decorator';
import { User } from '@features/users/entities/user.entity';
import { QuotesService } from './quotes.service';
import { CreateQuoteDto, QueryQuotesDto, SendQuoteDto } from './dto/quote.dto';

class RejectQuoteDto {
  @IsOptional()
  @MaxLength(2000)
  reason?: string;
}

@Controller('quotes')
export class QuotesController {
  constructor(private readonly quotesService: QuotesService) {}

  /** Gửi yêu cầu báo giá — không bắt buộc đăng nhập (đăng nhập thì gắn vào tài khoản) */
  @Post()
  @UseGuards(OptionalJwtAuthGuard)
  create(@Request() req: { user: User | null }, @Body() dto: CreateQuoteDto) {
    return this.quotesService.create(req.user, dto);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  findMine(@Request() req: { user: User }) {
    return this.quotesService.findMine(req.user.id);
  }

  /** Xem báo giá qua link bí mật trong email */
  @Get('view/:token')
  findByToken(@Param('token') token: string) {
    return this.quotesService.findByToken(token);
  }
}

@Controller('admin/quotes')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminQuotesController {
  constructor(private readonly quotesService: QuotesService) {}

  @Get()
  findAll(@Query() query: QueryQuotesDto) {
    return this.quotesService.findAllAdmin(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.quotesService.findOneAdmin(id);
  }

  @Patch(':id/send')
  send(@Param('id', ParseIntPipe) id: number, @Body() dto: SendQuoteDto) {
    return this.quotesService.send(id, dto);
  }

  @Patch(':id/reject')
  reject(@Param('id', ParseIntPipe) id: number, @Body() dto: RejectQuoteDto) {
    return this.quotesService.reject(id, dto.reason);
  }
}
