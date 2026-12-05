import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Movimiento } from '../entities/movimiento.entity';
import { MovimientosController } from './movimientos.controller';
import { MovimientosInterceptor } from './movimientos.interceptor';
import { MovimientosService } from './movimientos.service';

@Module({
  imports: [TypeOrmModule.forFeature([Movimiento])],
  controllers: [MovimientosController],
  providers: [
    MovimientosService,
    { provide: APP_INTERCEPTOR, useClass: MovimientosInterceptor },
  ],
  exports: [MovimientosService],
})
export class MovimientosModule {}
