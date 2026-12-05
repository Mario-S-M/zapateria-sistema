import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  ClaveDuenoDto,
  ConectorDto,
  ConfirmarDto,
  LoginDto,
  VerificarDto,
  RecuperarDto,
  RestablecerDto,
} from '../dto/auth.dto';
import { Dispositivo } from '../entities/dispositivo.entity';
import { AuthService } from './auth.service';
import { ipDe, Publico, Sesion, SoloDueno } from './decoradores';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Publico()
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.auth.login(dto, ipDe(req));
  }

  @Publico()
  @Post('verificar')
  @HttpCode(200)
  verificar(@Body() dto: VerificarDto) {
    return this.auth.verificarCodigo(dto.desafio, dto.codigo);
  }

  @Publico()
  @Post('recuperar')
  @HttpCode(200)
  recuperar(@Body() dto: RecuperarDto, @Req() req: Request) {
    return this.auth.recuperar(dto.cual, ipDe(req));
  }

  @Publico()
  @Post('restablecer')
  @HttpCode(200)
  restablecer(@Body() dto: RestablecerDto) {
    return this.auth.restablecer(dto.desafio, dto.codigo, dto.claveNueva);
  }

  @Get('yo')
  yo(@Sesion() d?: Dispositivo) {
    return this.auth.vista(this.exigida(d));
  }

  @Post('logout')
  @HttpCode(200)
  logout(@Sesion() d?: Dispositivo) {
    return this.auth.cerrar(this.exigida(d));
  }

  @Post('confirmar')
  @HttpCode(200)
  confirmar(@Body() dto: ConfirmarDto, @Sesion() d?: Dispositivo) {
    return this.auth.confirmar(dto.contrasena, this.exigida(d));
  }

  @Post('dueno')
  @HttpCode(200)
  dueno(@Body() dto: ClaveDuenoDto, @Sesion() d?: Dispositivo) {
    return this.auth.abrirDueno(dto.claveDueno, this.exigida(d));
  }

  @Get('dispositivos')
  @SoloDueno()
  dispositivos() {
    return this.auth.listar();
  }

  /** Acceso para programas (conector de Claude). El token se muestra una sola vez. */
  @Post('dispositivos/conector')
  @SoloDueno()
  conector(@Body() dto: ConectorDto) {
    return this.auth.abrirSesion(dto.nombre, 'conector').then((r) => ({
      token: r.token,
      nombre: r.dispositivo.nombre,
    }));
  }

  @Delete('dispositivos/:id')
  @SoloDueno()
  revocar(@Param('id', ParseUUIDPipe) id: string) {
    return this.auth.revocar(id);
  }

  private exigida(d?: Dispositivo): Dispositivo {
    if (!d) throw new UnauthorizedException('Inicia sesión para continuar');
    return d;
  }
}
