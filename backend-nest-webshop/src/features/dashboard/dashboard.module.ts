import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '@features/users/entities/user.entity';
import { Product } from '@features/products/entities/product.entity';
import { Order } from '@features/orders/entities/order.entity';
import { OrderDetail } from '@features/orders/entities/order-detail.entity';
import { RolesGuard } from '@shared/guards/roles.guard';
import { SettingsModule } from '@features/settings/settings.module';
import { DashboardService } from './dashboard.service';
import { DashboardController } from './dashboard.controller';

@Module({
  imports: [TypeOrmModule.forFeature([User, Product, Order, OrderDetail]), SettingsModule],
  controllers: [DashboardController],
  providers: [DashboardService, RolesGuard],
})
export class DashboardModule {}
