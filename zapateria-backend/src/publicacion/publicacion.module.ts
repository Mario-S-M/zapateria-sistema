import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Publicacion } from '../entities/publicacion.entity';
import { Zapato } from '../entities/zapato.entity';
import { UsoIa } from '../entities/uso-ia.entity';
import { Inventario } from '../entities/inventario.entity';
import { PublicacionController } from './publicacion.controller';
import { PublicacionService } from './publicacion.service';
import { RedesController } from '../redes/redes.controller';
import { RedesService } from '../redes/redes.service';
import { RedactorService } from './redactor.service';
import { BorradoresAutoService } from './borradores-auto.service';
import { MovimientosModule } from '../movimientos/movimientos.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Publicacion, Zapato, Inventario, UsoIa]),
    MovimientosModule,
  ],
  controllers: [PublicacionController, RedesController],
  providers: [
    RedesService,
    PublicacionService,
    RedactorService,
    BorradoresAutoService,
  ],
})
export class PublicacionModule {}
