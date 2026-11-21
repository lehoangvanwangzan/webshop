import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RolesGuard } from '@shared/guards/roles.guard';
import { Product } from '@features/products/entities/product.entity';
import { CustomersModule } from '@features/customers/customers.module';
import { SettingsModule } from '@features/settings/settings.module';
import { Quote } from './entities/quote.entity';
import { QuoteItem } from './entities/quote-item.entity';
import { QuotesService } from './quotes.service';
import { QuotesController, AdminQuotesController } from './quotes.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([Quote, QuoteItem, Product]),
    CustomersModule,
    SettingsModule,
  ],
  controllers: [QuotesController, AdminQuotesController],
  providers: [QuotesService, RolesGuard],
  exports: [QuotesService],
})
export class QuotesModule {}
