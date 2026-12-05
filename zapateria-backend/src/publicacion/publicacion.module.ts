import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Publicacion } from '../entities/publicacion.entity';
import { Zapato } from '../entities/zapato.entity';
import { UsoIa } from '../entities/uso-ia.entity';
import { Inventario } from '../entities/inventario.entity';
import { PublicacionController } from './publicacion.controller';
import { PublicacionService } from './publicacion.service';
import { RedactorService } from './redactor.service';

@Module({
  imports: [TypeOrmModule.forFeature([Publicacion, Zapato, Inventario, UsoIa])],
  controllers: [PublicacionController],
  providers: [PublicacionService, RedactorService],
})
export class PublicacionModule {}
