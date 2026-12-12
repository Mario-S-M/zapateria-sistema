import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { SoloDueno } from '../auth/decoradores';
import { Etapa } from './reglas';
import { RecordatoriosService } from './recordatorios.service';

const ETAPAS: Etapa[] = ['d15', 'd7', 'hoy'];

/** Plantilla del aviso de vencimiento y prueba de envío. Solo el dueño. */
@Controller('recordatorios-apartado')
export class RecordatoriosController {
  constructor(private readonly recordatorios: RecordatoriosService) {}

  /** Estado de la plantilla ante Meta. */
  @SoloDueno()
  @Get('plantilla')
  estado() {
    return this.recordatorios.estadoPlantilla();
  }

  /** Crea la plantilla y la manda a revisión de Meta. */
  @SoloDueno()
  @Post('plantilla')
  enviarAAprobacion() {
    return this.recordatorios.enviarPlantillaAAprobacion();
  }

  /** Manda ya el aviso de una etapa (d15, d7 u hoy) de un apartado, para probar. */
  @SoloDueno()
  @Post(':id/probar')
  probar(@Param('id') id: string, @Body('etapa') etapa: string) {
    const e = ETAPAS.includes(etapa as Etapa) ? (etapa as Etapa) : 'd7';
    return this.recordatorios.probar(id, e);
  }
}
