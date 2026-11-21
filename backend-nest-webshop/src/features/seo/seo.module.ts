import { Module } from '@nestjs/common';
import { ProductsModule } from '@features/products/products.module';
import { CategoriesModule } from '@features/categories/categories.module';
import { SeoController } from './seo.controller';

@Module({
  imports: [ProductsModule, CategoriesModule],
  controllers: [SeoController],
})
export class SeoModule {}
