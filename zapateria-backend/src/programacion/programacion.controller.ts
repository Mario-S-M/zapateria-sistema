import { Body, Controller, Get, Put } from '@nestjs/common';
import { ExigeSesion } from '../auth/decoradores';
import { GuardarProgramacionDto } from '../dto/programacion.dto';
import { ProgramacionService } from './programacion.service';

@Controller('programacion')
export class ProgramacionController {
  constructor(private readonly programacion: ProgramacionService) {}

  @Get()
  estado() {
    return this.programacion.estado();
  }

  /** Enciende publicaciones en las redes reales: siempre con sesión. */
  @Put()
  @ExigeSesion()
  guardar(@Body() dto: GuardarProgramacionDto) {
    return this.programacion.guardar(dto);
  }
}
