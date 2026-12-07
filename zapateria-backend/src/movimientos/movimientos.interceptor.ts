import {
  CallHandler,
  ExecutionContext,
  HttpException,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Response } from 'express';
import { from, Observable, throwError } from 'rxjs';
import { catchError, concatMap, map, switchMap } from 'rxjs/operators';
import { ipDe, PeticionConSesion } from '../auth/decoradores';
import { describir, resumir } from './describir';
import { MovimientosService } from './movimientos.service';
import { sanitizar } from './sanitizar';

const MUTACIONES = ['POST', 'PUT', 'PATCH', 'DELETE'];

/** Registra todo lo que cambia algo, haya salido bien o mal. Cubre rutas futuras. */
@Injectable()
export class MovimientosInterceptor implements NestInterceptor {
  constructor(private readonly movimientos: MovimientosService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<PeticionConSesion>();
    const ruta = req.originalUrl ?? req.url;
    // El MCP del asesor es de solo lectura aunque use POST; los mensajes de WhatsApp son de
    // clientes: no se guardan ni sus números ni lo que escriben.
    if (
      !MUTACIONES.includes(req.method) ||
      /^\/(api\/)?(mcp|whatsapp|chats)\b/.test(ruta)
    ) {
      return next.handle();
    }
    const d = describir(req.method, ruta);
    const cuerpo: unknown = req.body;

    return from(
      this.movimientos.fotoPrevia(d.recurso, d.recursoId, cuerpo, ruta),
    ).pipe(
      switchMap((antes) => {
        const guardar = (ok: boolean, codigo: number, respuesta: unknown) => {
          const r = (respuesta ?? {}) as {
            id?: string;
            dispositivo?: { id: string; nombre: string };
          };
          // En el login la sesión nace durante la petición.
          const quien = req.dispositivo ?? r.dispositivo;
          const c = cuerpo as { nombre?: string; dispositivo?: string };
          const intento = [c?.nombre, c?.dispositivo]
            .filter((x) => typeof x === 'string')
            .join(' · ');
          return this.movimientos.registrar({
            dispositivoId: quien?.id ?? null,
            dispositivoNombre:
              quien?.nombre ??
              (intento ? `${intento} (sin sesión)` : 'sin sesión'),
            accion: d.accion,
            recurso: d.recurso,
            recursoId: d.recursoId ?? r.id ?? null,
            resumen: `${ok ? '' : 'falló · '}${resumir(d, respuesta, antes, cuerpo)}`,
            antes: sanitizar(antes),
            despues: ok ? sanitizar(respuesta) : { error: respuesta },
            datos: sanitizar(cuerpo),
            ok,
            codigo,
            ip: ipDe(req),
          });
        };
        return next.handle().pipe(
          concatMap((respuesta: unknown) => {
            const codigo = ctx
              .switchToHttp()
              .getResponse<Response>().statusCode;
            return from(guardar(true, codigo, respuesta)).pipe(
              map(() => respuesta),
            );
          }),
          catchError((err: unknown) => {
            const codigo = err instanceof HttpException ? err.getStatus() : 500;
            const mensaje =
              err instanceof HttpException ? err.message : 'Error interno';
            return from(guardar(false, codigo, mensaje)).pipe(
              switchMap(() => throwError(() => err)),
            );
          }),
        );
      }),
    );
  }
}
