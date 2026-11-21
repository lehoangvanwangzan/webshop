import { Body, Controller, Get, Param, ParseIntPipe, Put, Query, UseGuards } from '@nestjs/common';
import { ArrayMaxSize, IsArray, IsInt, IsString, MaxLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { JwtAuthGuard } from '@features/auth/guards/jwt-auth.guard';
import { RolesGuard } from '@shared/guards/roles.guard';
import { Roles } from '@shared/decorators/roles.decorator';
import { WarrantyService } from './warranty.service';

class SerialItemDto {
  @Type(() => Number)
  @IsInt()
  order_detail_id: number;

  @IsArray()
  @ArrayMaxSize(999)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  serials: string[];
}

class SetSerialsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SerialItemDto)
  items: SerialItemDto[];
}

/** Tra cứu bảo hành theo serial — công khai, không cần đăng nhập */
@Controller('warranty')
export class WarrantyController {
  constructor(private readonly warrantyService: WarrantyService) {}

  @Get('lookup')
  lookup(@Query('serial') serial: string) {
    return this.warrantyService.lookup(serial);
  }
}

@Controller('admin/orders')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminSerialsController {
  constructor(private readonly warrantyService: WarrantyService) {}

  @Get(':id/serials')
  findForOrder(@Param('id', ParseIntPipe) id: number) {
    return this.warrantyService.findForOrder(id);
  }

  @Put(':id/serials')
  setSerials(@Param('id', ParseIntPipe) id: number, @Body() dto: SetSerialsDto) {
    return this.warrantyService.setSerials(id, dto.items);
  }
}
