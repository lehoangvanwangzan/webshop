import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Product } from '@features/products/entities/product.entity';
import { RolesGuard } from '@shared/guards/roles.guard';
import { ShopeeShop } from './entities/shopee-shop.entity';
import { ShopeeItem } from './entities/shopee-item.entity';
import { ShopeeAdminController, ShopeeCallbackController } from './shopee.controller';
import { ShopeeService } from './shopee.service';

@Module({
  imports: [TypeOrmModule.forFeature([ShopeeShop, ShopeeItem, Product])],
  controllers: [ShopeeAdminController, ShopeeCallbackController],
  providers: [ShopeeService, RolesGuard],
})
export class ShopeeModule {}
