import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PaymentMethod } from './entities/payment-method.entity';
import { Transaction } from './entities/transaction.entity';
import { PaymentsService } from './payments.service';
import { VnpayService } from './vnpay.service';
import { PaymentResultController } from './payment-result.controller';
import { AdminPaymentMethodsController } from './admin-payment-methods.controller';
import { RolesGuard } from '@shared/guards/roles.guard';

@Module({
  imports: [TypeOrmModule.forFeature([PaymentMethod, Transaction])],
  controllers: [AdminPaymentMethodsController, PaymentResultController],
  providers: [PaymentsService, VnpayService, RolesGuard],
  exports: [PaymentsService],
})
export class PaymentsModule {}
