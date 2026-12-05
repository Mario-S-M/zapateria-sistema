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
import { Programacion } from '../entities/programacion.entity';
import { ProgramacionController } from '../programacion/programacion.controller';
import { ProgramacionService } from '../programacion/programacion.service';
import { MovimientosModule } from '../movimientos/movimientos.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Publicacion,
      Zapato,
      Inventario,
      UsoIa,
      Programacion,
    ]),
    MovimientosModule,
  ],
  controllers: [PublicacionController, RedesController, ProgramacionController],
  providers: [
    RedesService,
    PublicacionService,
    RedactorService,
    BorradoresAutoService,
    ProgramacionService,
  ],
})
export class PublicacionModule {}
