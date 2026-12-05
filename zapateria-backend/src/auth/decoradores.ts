import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Request } from 'express';
import type { Dispositivo } from '../entities/dispositivo.entity';

export const ES_PUBLICO = 'esPublico';
export const SOLO_DUENO = 'soloDueno';

/** Ruta que no pide sesión. */
export const Publico = () => SetMetadata(ES_PUBLICO, true);

/** Exige sesión y que el área del dueño esté abierta (clave de dueño). */
export const SoloDueno = () => SetMetadata(SOLO_DUENO, true);

export type PeticionConSesion = Request & { dispositivo?: Dispositivo };

export const Sesion = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) =>
    ctx.switchToHttp().getRequest<PeticionConSesion>().dispositivo,
);

/** Detrás de Cloudflare y nginx la IP real llega en un header. */
export const ipDe = (req: Request): string =>
  (req.headers['cf-connecting-ip'] as string) ||
  (req.headers['x-real-ip'] as string) ||
  req.ip ||
  'desconocida';
