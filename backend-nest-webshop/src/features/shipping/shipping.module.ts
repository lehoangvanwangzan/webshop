import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RolesGuard } from '@shared/guards/roles.guard';
import { ShippingProvider } from './entities/shipping-provider.entity';
import { ShippingMethod } from './entities/shipping-method.entity';
import { Shipment } from './entities/shipment.entity';
import { ShippingService } from './shipping.service';
import { AdminShippingController } from './admin-shipping.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([ShippingProvider, ShippingMethod, Shipment]),
  ],
  controllers: [AdminShippingController],
  providers: [ShippingService, RolesGuard],
  exports: [ShippingService],
})
export class ShippingModule {}
