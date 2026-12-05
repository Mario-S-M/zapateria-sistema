import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Intentos } from '../auth/intentos';
import { Abono } from '../entities/abono.entity';
import { Apartado } from '../entities/apartado.entity';
import { Color } from '../entities/color.entity';
import { Movimiento } from '../entities/movimiento.entity';
import { Venta } from '../entities/venta.entity';
import { MovimientosModule } from '../movimientos/movimientos.module';
import { CorreoModule } from './correo.module';
import { EnviosController } from './envios.controller';
import { ResumenService } from './resumen.service';
import { TicketsService } from './tickets.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Venta, Apartado, Abono, Color, Movimiento]),
    CorreoModule,
    MovimientosModule,
  ],
  controllers: [EnviosController],
  providers: [TicketsService, ResumenService, Intentos],
})
export class EnviosModule {}
