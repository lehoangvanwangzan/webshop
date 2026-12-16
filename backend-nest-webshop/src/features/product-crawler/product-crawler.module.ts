import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Product } from '@features/products/entities/product.entity';
import { ProductImage } from '@features/products/entities/product-image.entity';
import { Category } from '@features/categories/entities/category.entity';
import { ChildCategory } from '@features/categories/entities/child-category.entity';
import { Brand } from '@features/brands/entities/brand.entity';
import { ProductsModule } from '@features/products/products.module';
import { RolesGuard } from '@shared/guards/roles.guard';
import { ProductCrawlerController } from './product-crawler.controller';
import { ProductCrawlerService } from './product-crawler.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Product, ProductImage, Category, ChildCategory, Brand]),
    ProductsModule,
  ],
  controllers: [ProductCrawlerController],
  providers: [ProductCrawlerService, RolesGuard],
})
export class ProductCrawlerModule {}
