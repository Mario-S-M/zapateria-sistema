import {
  Body,
  Controller,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ExigeSesion } from '../auth/decoradores';
import { PublicarRedesDto } from '../dto/redes.dto';
import { RedesService } from './redes.service';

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
}
