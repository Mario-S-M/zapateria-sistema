import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { MovimientosService } from '../movimientos/movimientos.service';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { ES_PUBLICO, SOLO_DUENO } from './decoradores';

function preparar(opciones: {
  marca?: string;
  sesion?: { duenoHasta: Date | null } | null;
  token?: boolean;
  metodo?: string;
}) {
  const reflector = {
    getAllAndOverride: (m: string) => m === opciones.marca,
  } as unknown as Reflector;
  const auth = {
    sesionDe: jest
      .fn()
      .mockResolvedValue(
        opciones.sesion ? { id: 'd', nombre: 'Cel', ...opciones.sesion } : null,
      ),
  } as unknown as AuthService;
  const registrar = jest.fn().mockResolvedValue(undefined);
  const guard = new AuthGuard(reflector, auth, {
    registrar,
  } as unknown as MovimientosService);
  const req = {
    method: opciones.metodo ?? 'DELETE',
    originalUrl: '/ventas/1',
    headers: opciones.token ? { authorization: 'Bearer abc' } : {},
  };
  const ctx = {
    getHandler: () => null,
    getClass: () => null,
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
  return { pasa: () => guard.canActivate(ctx), registrar };
}

describe('AuthGuard', () => {
  const antes = process.env.AUTH_OBLIGATORIA;
  afterEach(() => {
    process.env.AUTH_OBLIGATORIA = antes;
  });

  it('sin sesión rechaza y lo anota', async () => {
    delete process.env.AUTH_OBLIGATORIA;
    const g = preparar({});
    await expect(g.pasa()).rejects.toThrow('Inicia sesión');
    expect(g.registrar).toHaveBeenCalled();
  });

  it('las rutas públicas pasan', async () => {
    await expect(preparar({ marca: ES_PUBLICO }).pasa()).resolves.toBe(true);
  });

  it('en transición deja pasar sin token, pero no un token revocado', async () => {
    process.env.AUTH_OBLIGATORIA = 'false';
    await expect(preparar({}).pasa()).resolves.toBe(true);
    await expect(
      preparar({ token: true, sesion: null }).pasa(),
    ).rejects.toThrow();
  });

  it('el área del dueño exige la elevación vigente, aun en transición', async () => {
    process.env.AUTH_OBLIGATORIA = 'false';
    await expect(preparar({ marca: SOLO_DUENO }).pasa()).rejects.toThrow();
    const vencida = { duenoHasta: new Date(Date.now() - 1000) };
    await expect(
      preparar({ marca: SOLO_DUENO, token: true, sesion: vencida }).pasa(),
    ).rejects.toThrow('dueño');
    const vigente = { duenoHasta: new Date(Date.now() + 1000) };
    await expect(
      preparar({ marca: SOLO_DUENO, token: true, sesion: vigente }).pasa(),
    ).resolves.toBe(true);
  });
});
