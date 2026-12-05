import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CorreoModule } from '../correo/correo.module';
import { Aviso } from '../entities/aviso.entity';
import { Grupo } from '../entities/grupo.entity';
import { Inventario } from '../entities/inventario.entity';
import { Publicacion } from '../entities/publicacion.entity';
import { Zapato } from '../entities/zapato.entity';
import { AvisosController } from './avisos.controller';
import { AvisosService } from './avisos.service';
import { GruposController } from './grupos.controller';
import { GruposService } from './grupos.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Grupo, Publicacion, Aviso, Zapato, Inventario]),
    CorreoModule,
  ],
  controllers: [GruposController, AvisosController],
  providers: [GruposService, AvisosService],
})
export class GruposModule {}
