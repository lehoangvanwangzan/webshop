import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RolesGuard } from '@shared/guards/roles.guard';
import { WarrantySerial } from './entities/warranty-serial.entity';
import { WarrantyService } from './warranty.service';
import { WarrantyController, AdminSerialsController } from './warranty.controller';

@Module({
  imports: [TypeOrmModule.forFeature([WarrantySerial])],
  controllers: [WarrantyController, AdminSerialsController],
  providers: [WarrantyService, RolesGuard],
  exports: [WarrantyService],
})
export class WarrantyModule {}
