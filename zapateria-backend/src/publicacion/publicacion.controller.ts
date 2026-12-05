import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { PublicacionService } from './publicacion.service';
import {
  CreatePublicacionDto,
  UpdatePublicacionDto,
} from '../dto/publicacion.dto';

@Controller('publicaciones')
export class PublicacionController {
  constructor(private readonly service: PublicacionService) {}

  @Get()
  resumen() {
    return this.service.resumen();
  }

  @Get('cuota')
  cuota() {
    return this.service.cuota();
  }

  @Get(':id')
  detalle(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.detalle(id);
  }

  @Post()
  crear(@Body() dto: CreatePublicacionDto) {
    return this.service.crear(dto.zapatoId);
  }

  @Post(':id/generar')
  generar(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.generar(id);
  }

  @Put(':id')
  actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePublicacionDto,
  ) {
    return this.service.actualizar(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  eliminar(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.eliminar(id);
  }
}
