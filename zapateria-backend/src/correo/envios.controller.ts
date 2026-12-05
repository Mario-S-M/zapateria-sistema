import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ExigeSesion, Sesion, SoloDueno } from '../auth/decoradores';
import { EnviarTicketDto } from '../dto/correo.dto';
import { Dispositivo } from '../entities/dispositivo.entity';
import { ResumenService } from './resumen.service';
import { TicketsService } from './tickets.service';

@Controller('correo')
export class EnviosController {
  constructor(
    private readonly tickets: TicketsService,
    private readonly resumen: ResumenService,
  ) {}

  /** Siempre con sesión: manda correos a direcciones externas. */
  @Post('ticket')
  @HttpCode(200)
  @ExigeSesion()
  ticket(@Body() dto: EnviarTicketDto, @Sesion() d: Dispositivo) {
    return this.tickets.enviar(dto.folio, dto.correo, d.id);
  }

  @Post('resumen')
  @HttpCode(200)
  @SoloDueno()
  resumenDeHoy() {
    return this.resumen.enviar();
  }
}
