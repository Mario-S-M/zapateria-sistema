import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { SoloDueno } from '../auth/decoradores';
import { Etapa } from './reglas';
import { RecordatoriosService } from './recordatorios.service';

const ETAPAS: Etapa[] = ['d7', 'hoy'];

/** Plantillas de avisos y cupones y prueba de envío. Solo el dueño. */
@Controller('recordatorios-apartado')
export class RecordatoriosController {
  constructor(private readonly recordatorios: RecordatoriosService) {}

  /** Estado ante Meta de las 4 plantillas (avisos y cupones). */
  @SoloDueno()
  @Get('plantillas')
  estado() {
    return this.recordatorios.estadoPlantillas();
  }

  /** Crea las 4 plantillas y las manda a revisión de Meta. */
  @SoloDueno()
  @Post('plantillas')
  enviarAAprobacion() {
    return this.recordatorios.enviarPlantillasAAprobacion();
  }

  /** Manda ya el aviso de una etapa (d7 u hoy) de un apartado, para probar. */
  @SoloDueno()
  @Post(':id/probar')
  probar(@Param('id') id: string, @Body('etapa') etapa: string) {
    const e = ETAPAS.includes(etapa as Etapa) ? (etapa as Etapa) : 'd7';
    return this.recordatorios.probar(id, e);
  }
}
