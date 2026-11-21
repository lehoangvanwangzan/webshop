import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { IsBoolean } from 'class-validator';
import { JwtAuthGuard } from '@features/auth/guards/jwt-auth.guard';
import { RolesGuard } from '@shared/guards/roles.guard';
import { Roles } from '@shared/decorators/roles.decorator';
import { PaymentsService } from './payments.service';

class TogglePaymentMethodDto {
  @IsBoolean()
  is_active: boolean;
}

@Controller('admin/payment-methods')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminPaymentMethodsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get()
  findAll() {
    return this.paymentsService.findAll();
  }

  @Patch(':id')
  toggle(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: TogglePaymentMethodDto,
  ) {
    return this.paymentsService.setActive(id, dto.is_active);
  }
}
