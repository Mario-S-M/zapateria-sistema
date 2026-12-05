import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { CrearGrupoDto } from '../dto/grupo.dto';
import { GruposService } from './grupos.service';

@Controller()
export class GruposController {
  constructor(private readonly grupos: GruposService) {}

  @Get('grupos')
  listar() {
    return this.grupos.listar();
  }

  @Post('grupos')
  crear(@Body() dto: CrearGrupoDto) {
    return this.grupos.crear(dto);
  }

  @Delete('grupos/:id')
  eliminar(@Param('id', ParseUUIDPipe) id: string) {
    return this.grupos.eliminar(id);
  }

  @Put('publicaciones/:id/compartido/:grupoId')
  marcar(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('grupoId', ParseUUIDPipe) grupoId: string,
  ) {
    return this.grupos.marcar(id, grupoId, true);
  }

  @Delete('publicaciones/:id/compartido/:grupoId')
  desmarcar(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('grupoId', ParseUUIDPipe) grupoId: string,
  ) {
    return this.grupos.marcar(id, grupoId, false);
  }
}
