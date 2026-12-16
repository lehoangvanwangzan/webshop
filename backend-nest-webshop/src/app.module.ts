import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DatabaseModule } from './core/database/database.module';
import { LoggerModule } from './core/logger/logger.module';
import { MailModule } from './core/mail/mail.module';
import { AuthModule } from '@features/auth/auth.module';
import { BrandsModule } from '@features/brands/brands.module';
import { CategoriesModule } from '@features/categories/categories.module';
import { ProductsModule } from '@features/products/products.module';
import { UsersModule } from '@features/users/users.module';
import { DashboardModule } from '@features/dashboard/dashboard.module';
import { BannersModule } from '@features/banners/banners.module';
import { CustomersModule } from '@features/customers/customers.module';
import { CartModule } from '@features/cart/cart.module';
import { PaymentsModule } from '@features/payments/payments.module';
import { OrdersModule } from '@features/orders/orders.module';
import { SettingsModule } from '@features/settings/settings.module';
import { CouponsModule } from '@features/coupons/coupons.module';
import { ReviewsModule } from '@features/reviews/reviews.module';
import { WishlistModule } from '@features/wishlist/wishlist.module';
import { ShippingModule } from '@features/shipping/shipping.module';
import { ReturnsModule } from '@features/returns/returns.module';
import { SeoModule } from '@features/seo/seo.module';
import { WarrantyModule } from '@features/warranty/warranty.module';
import { QuotesModule } from '@features/quotes/quotes.module';
import { ProductCrawlerModule } from '@features/product-crawler/product-crawler.module';
import { ShopeeModule } from '@features/shopee/shopee.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    LoggerModule,
    MailModule,
    DatabaseModule,
    AuthModule,
    BrandsModule,
    CategoriesModule,
    ProductsModule,
    UsersModule,
    DashboardModule,
    BannersModule,
    CustomersModule,
    CartModule,
    PaymentsModule,
    OrdersModule,
    SettingsModule,
    CouponsModule,
    ReviewsModule,
    WishlistModule,
    ShippingModule,
    ReturnsModule,
    SeoModule,
    WarrantyModule,
    QuotesModule,
    ProductCrawlerModule,
    ShopeeModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
