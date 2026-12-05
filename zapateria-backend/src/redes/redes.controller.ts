import {
  Body,
  Controller,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Delete,
  ParseEnumPipe,
  Put,
} from '@nestjs/common';
import { ExigeSesion } from '../auth/decoradores';
import { PublicarRedesDto } from '../dto/redes.dto';
import { RedesService } from './redes.service';
import type { Destino } from '../entities/publicacion.entity';

@Controller('publicaciones')
export class RedesController {
  constructor(private readonly redes: RedesService) {}

  /** Publica en las redes reales de la tienda: siempre con sesión. */
  @Post(':id/redes')
  @HttpCode(200)
  @ExigeSesion()
  publicar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PublicarRedesDto,
  ) {
    return this.redes.publicar(id, dto.destinos, dto.repetir);
  }

  @Put(':id/redes')
  @ExigeSesion()
  actualizar(@Param('id', ParseUUIDPipe) id: string) {
    return this.redes.actualizarTexto(id);
  }

  @Delete(':id/redes/:destino')
  @ExigeSesion()
  bajar(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('destino', new ParseEnumPipe(['facebook', 'instagram']))
    destino: Destino,
  ) {
    return this.redes.bajar(id, destino);
  }
}
