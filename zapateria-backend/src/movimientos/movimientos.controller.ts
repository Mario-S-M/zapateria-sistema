import { Controller, Get, Query } from '@nestjs/common';
import { SoloDueno } from '../auth/decoradores';
import { ConsultaMovimientosDto } from '../dto/movimiento.dto';
import { MovimientosService } from './movimientos.service';

@Controller('movimientos')
export class MovimientosController {
  constructor(private readonly service: MovimientosService) {}

  @Get()
  @SoloDueno()
  consultar(@Query() consulta: ConsultaMovimientosDto) {
    return this.service.consultar(consulta);
  }
}
