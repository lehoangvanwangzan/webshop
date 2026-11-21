import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RolesGuard } from '@shared/guards/roles.guard';
import { Order } from '@features/orders/entities/order.entity';
import { CustomersModule } from '@features/customers/customers.module';
import { SettingsModule } from '@features/settings/settings.module';
import {
  ReturnReason,
  ReturnRequest,
  ReturnItem,
  Refund,
} from './entities/return.entity';
import { ReturnsService } from './returns.service';
import {
  ReturnsController,
  AdminReturnsController,
} from './returns.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ReturnReason,
      ReturnRequest,
      ReturnItem,
      Refund,
      Order,
    ]),
    CustomersModule,
    SettingsModule,
  ],
  controllers: [ReturnsController, AdminReturnsController],
  providers: [ReturnsService, RolesGuard],
})
export class ReturnsModule {}
