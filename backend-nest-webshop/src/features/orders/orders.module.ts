import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Order } from './entities/order.entity';
import { OrderDetail } from './entities/order-detail.entity';
import { Customer } from '@features/customers/entities/customer.entity';
import { CustomersModule } from '@features/customers/customers.module';
import { CartModule } from '@features/cart/cart.module';
import { PaymentsModule } from '@features/payments/payments.module';
import { SettingsModule } from '@features/settings/settings.module';
import { CouponsModule } from '@features/coupons/coupons.module';
import { ShippingModule } from '@features/shipping/shipping.module';
import { WarrantyModule } from '@features/warranty/warranty.module';
import { QuotesModule } from '@features/quotes/quotes.module';
import { OrdersController } from './orders.controller';
import { AdminOrdersController } from './admin-orders.controller';
import { OrdersService } from './orders.service';
import { OrderNotificationsService } from './order-notifications.service';
import { RolesGuard } from '@shared/guards/roles.guard';

@Module({
  imports: [
    TypeOrmModule.forFeature([Order, OrderDetail, Customer]),
    CustomersModule,
    CartModule,
    PaymentsModule,
    SettingsModule,
    CouponsModule,
    ShippingModule,
    WarrantyModule,
    QuotesModule,
  ],
  controllers: [OrdersController, AdminOrdersController],
  providers: [OrdersService, OrderNotificationsService, RolesGuard],
  exports: [OrdersService],
})
export class OrdersModule {}
