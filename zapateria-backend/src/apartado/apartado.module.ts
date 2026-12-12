import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Apartado } from '../entities/apartado.entity';
import { ApartadoItem } from '../entities/apartado-item.entity';
import { Abono } from '../entities/abono.entity';
import { ConversacionWa } from '../entities/conversacion-wa.entity';
import { CuponesModule } from '../cupones/cupones.module';
import { RecordatoriosController } from './recordatorios.controller';
import { RecordatoriosService } from './recordatorios.service';
import { ApartadoController } from './apartado.controller';
import { ApartadoService } from './apartado.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Apartado, ApartadoItem, Abono, ConversacionWa]),
    CuponesModule,
  ],
  controllers: [ApartadoController, RecordatoriosController],
  providers: [ApartadoService, RecordatoriosService],
})
export class ApartadoModule {}
