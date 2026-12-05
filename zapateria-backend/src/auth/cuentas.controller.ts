import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import {
  ActualizarCuentaDto,
  CompartidaDto,
  CrearCuentaDto,
} from '../dto/cuenta.dto';
import { CuentasService } from './cuentas.service';
import { SoloDueno } from './decoradores';

/** Altas y cambios de cuentas: solo con la clave del dueño. */
@SoloDueno()
@Controller('auth')
export class CuentasController {
  constructor(private readonly cuentas: CuentasService) {}

  @Get('cuentas')
  listar() {
    return this.cuentas.listar();
  }

  @Post('cuentas')
  crear(@Body() dto: CrearCuentaDto) {
    return this.cuentas.crear(dto);
  }

  @Put('cuentas/:id')
  actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActualizarCuentaDto,
  ) {
    return this.cuentas.actualizar(id, dto);
  }

  @Put('compartida')
  compartida(@Body() dto: CompartidaDto) {
    return this.cuentas.compartida(dto.permitir);
  }
}
