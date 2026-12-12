import { Controller, Get, Param, Query } from '@nestjs/common';
import { CuponesService } from './cupones.service';

@Controller('cupones')
export class CuponesController {
  constructor(private readonly cupones: CuponesService) {}

  /** Lista de cupones: de quién son, cuánto queda y si ya se canjearon. */
  @Get()
  listar(
    @Query('q') q?: string,
    @Query('estado') estado?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.cupones.listar({
      q,
      estado,
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  /** Dirección de la imagen del QR (se genera la primera vez que se pide). */
  @Get(':codigo/qr')
  async qr(@Param('codigo') codigo: string) {
    const c = await this.cupones.buscarPorCodigo(codigo);
    return { codigo: c.codigo, url: await this.cupones.generarQr(c) };
  }

  @Get(':codigo')
  async consultar(@Param('codigo') codigo: string) {
    const c = await this.cupones.buscarPorCodigo(codigo);
    return {
      codigo: c.codigo,
      clienteNombre: c.clienteNombre,
      clienteTelefono: c.clienteTelefono,
      saldo: c.saldo,
      montoInicial: c.montoInicial,
      estado: c.estado,
      vence: c.vence,
    };
  }
}
