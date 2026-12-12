import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Cupon } from '../entities/cupon.entity';
import { Venta } from '../entities/venta.entity';
import { Apartado } from '../entities/apartado.entity';
import { CuponesController } from './cupones.controller';
import { CuponesService } from './cupones.service';
import { CuponNotificador } from './cupon-notificador.service';

@Module({
  imports: [TypeOrmModule.forFeature([Cupon, Venta, Apartado])],
  controllers: [CuponesController],
  providers: [CuponesService, CuponNotificador],
  exports: [CuponesService, CuponNotificador],
})
export class CuponesModule {}
