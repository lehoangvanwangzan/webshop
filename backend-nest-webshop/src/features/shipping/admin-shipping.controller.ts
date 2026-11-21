import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '@features/auth/guards/jwt-auth.guard';
import { RolesGuard } from '@shared/guards/roles.guard';
import { Roles } from '@shared/decorators/roles.decorator';
import { ShippingService } from './shipping.service';

@Controller('admin/shipping-providers')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminShippingController {
  constructor(private readonly shippingService: ShippingService) {}

  /** Danh sách đơn vị vận chuyển cho ô chọn khi giao hàng */
  @Get()
  findAll() {
    return this.shippingService.findActiveProviders();
  }
}
