import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ES_PUBLICO,
  EXIGE_SESION,
  PERMITE_CAMBIO,
  ipDe,
  PeticionConSesion,
  SOLO_DUENO,
} from './decoradores';
import { describir, resumir } from '../movimientos/describir';
import { MovimientosService } from '../movimientos/movimientos.service';
import { AuthService } from './auth.service';

/** `AUTH_OBLIGATORIA=false` solo durante la transición, mientras se actualizan los equipos. */
export const authObligatoria = () => process.env.AUTH_OBLIGATORIA !== 'false';

@Injectable()
export class AuthGuard implements CanActivate {
  private rechazosAnonimos = { n: 0, desde: 0 };

  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
    private readonly movimientos: MovimientosService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const marcas = [ctx.getHandler(), ctx.getClass()];
    const publico = this.reflector.getAllAndOverride<boolean>(
      ES_PUBLICO,
      marcas,
    );
    const soloDueno = this.reflector.getAllAndOverride<boolean>(
      SOLO_DUENO,
      marcas,
    );
    const exigeSesion = this.reflector.getAllAndOverride<boolean>(
      EXIGE_SESION,
      marcas,
    );
    const req = ctx.switchToHttp().getRequest<PeticionConSesion>();

    const token = /^Bearer\s+(\S+)$/i.exec(
      req.headers.authorization ?? '',
    )?.[1];
    if (token) req.dispositivo = (await this.auth.sesionDe(token)) ?? undefined;
    if (publico) return true;
    if (
      req.dispositivo?.debeCambiar &&
      !this.reflector.getAllAndOverride<boolean>(PERMITE_CAMBIO, marcas)
    ) {
      await this.anotarRechazo(req, 403, 'Falta cambiar la contraseña');
      throw new ForbiddenException('Primero cambia tu contraseña');
    }

    if (!req.dispositivo) {
      // Un token inválido siempre se rechaza: así un equipo revocado vuelve al login.
      if (token || soloDueno || exigeSesion || authObligatoria()) {
        await this.anotarRechazo(req, 401, 'Sesión requerida');
        throw new UnauthorizedException('Inicia sesión para continuar');
      }
      return true;
    }
    if (
      soloDueno &&
      !((req.dispositivo.duenoHasta?.getTime() ?? 0) > Date.now())
    ) {
      await this.anotarRechazo(req, 403, 'Falta la clave del dueño');
      throw new ForbiddenException('Se requiere la clave del dueño');
    }
    return true;
  }

  /** Los intentos de cambiar algo sin permiso también quedan (con tope por hora). */
  private async anotarRechazo(
    req: PeticionConSesion,
    codigo: number,
    motivo: string,
  ) {
    if (req.method === 'GET' || req.method === 'OPTIONS') return;
    if (!req.dispositivo) {
      const ahora = Date.now();
      if (ahora - this.rechazosAnonimos.desde > 3600000) {
        this.rechazosAnonimos = { n: 0, desde: ahora };
      }
      if (++this.rechazosAnonimos.n > 100) return;
    }
    const d = describir(req.method, req.originalUrl ?? req.url);
    await this.movimientos.registrar({
      dispositivoId: req.dispositivo?.id ?? null,
      dispositivoNombre: req.dispositivo?.nombre ?? 'sin sesión',
      ...d,
      resumen: `rechazado · ${resumir(d)}`,
      antes: null,
      despues: { error: motivo },
      datos: null,
      ok: false,
      codigo,
      ip: ipDe(req),
    });
  }
}
