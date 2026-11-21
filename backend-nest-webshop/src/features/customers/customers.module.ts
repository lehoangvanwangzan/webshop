import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '@features/users/entities/user.entity';
import { Customer } from './entities/customer.entity';
import { CustomersService } from './customers.service';
import { ProfileService } from './profile.service';
import { ProfileController } from './profile.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Customer, User])],
  controllers: [ProfileController],
  providers: [CustomersService, ProfileService],
  exports: [CustomersService],
})
export class CustomersModule {}
