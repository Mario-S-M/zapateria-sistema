import { Controller, Get, Header, HttpCode, Param, Post } from '@nestjs/common';
import { Publico } from '../auth/decoradores';
import { AvisosService } from './avisos.service';

/**
 * Se abren desde el correo, en el celular y sin sesión: el token largo del enlace solo
 * permite responder ese aviso. Cambiar algo exige pulsar un botón (POST).
 */
@Controller('avisos')
export class AvisosController {
  constructor(private readonly avisos: AvisosService) {}

  @Publico()
  @Get(':token')
  @Header('Content-Type', 'text/html; charset=utf-8')
  ver(@Param('token') token: string) {
    return this.avisos.pagina(token);
  }

  @Publico()
  @Post(':token/compartido')
  @HttpCode(200)
  @Header('Content-Type', 'text/html; charset=utf-8')
  compartido(@Param('token') token: string) {
    return this.avisos.responder(token, true);
  }

  @Publico()
  @Post(':token/saltado')
  @HttpCode(200)
  @Header('Content-Type', 'text/html; charset=utf-8')
  saltado(@Param('token') token: string) {
    return this.avisos.responder(token, false);
  }
}
