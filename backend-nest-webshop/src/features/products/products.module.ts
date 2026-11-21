import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Product } from './entities/product.entity';
import { ProductImage } from './entities/product-image.entity';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { RolesGuard } from '@shared/guards/roles.guard';
import { Category } from '@features/categories/entities/category.entity';
import { ChildCategory } from '@features/categories/entities/child-category.entity';
import { Brand } from '@features/brands/entities/brand.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Product, ProductImage, Category, ChildCategory, Brand])],
  controllers: [ProductsController],
  providers: [ProductsService, RolesGuard],
  exports: [ProductsService],
})
export class ProductsModule {}
