import { Controller, HttpCode, Post, Query } from '@nestjs/common';
import { SoloDueno } from '../auth/decoradores';
import { CaracteristicasService } from './caracteristicas.service';

@Controller('caracteristicas')
export class CaracteristicasController {
  constructor(private readonly caracteristicas: CaracteristicasService) {}

  /** Pone características a los calzados que no tienen (`?todos=1` rehace todos). */
  @Post('clasificar')
  @SoloDueno()
  @HttpCode(200)
  clasificar(@Query('todos') todos?: string) {
    return this.caracteristicas.clasificar(todos === '1');
  }
}
