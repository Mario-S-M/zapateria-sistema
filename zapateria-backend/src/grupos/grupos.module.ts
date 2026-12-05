import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Grupo } from '../entities/grupo.entity';
import { Publicacion } from '../entities/publicacion.entity';
import { GruposController } from './grupos.controller';
import { GruposService } from './grupos.service';

@Module({
  imports: [TypeOrmModule.forFeature([Grupo, Publicacion])],
  controllers: [GruposController],
  providers: [GruposService],
})
export class GruposModule {}
