import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Zapato } from '../entities/zapato.entity';
import { CaracteristicasController } from './caracteristicas.controller';
import { CaracteristicasService } from './caracteristicas.service';

@Module({
  imports: [TypeOrmModule.forFeature([Zapato])],
  controllers: [CaracteristicasController],
  providers: [CaracteristicasService],
  exports: [CaracteristicasService],
})
export class CaracteristicasModule {}
