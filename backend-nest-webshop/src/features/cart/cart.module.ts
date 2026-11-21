import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Cart } from './entities/cart.entity';
import { CartItem } from './entities/cart-item.entity';
import { Product } from '@features/products/entities/product.entity';
import { CustomersModule } from '@features/customers/customers.module';
import { CartController } from './cart.controller';
import { GuestCartController } from './guest-cart.controller';
import { CartService } from './cart.service';

@Module({
  imports: [TypeOrmModule.forFeature([Cart, CartItem, Product]), CustomersModule],
  controllers: [CartController, GuestCartController],
  providers: [CartService],
  exports: [CartService],
})
export class CartModule {}
