import {
  CallHandler,
  ExecutionContext,
  NotFoundException,
} from '@nestjs/common';
import { firstValueFrom, of, throwError } from 'rxjs';
import { describir, resumir } from './describir';
import { MovimientosInterceptor } from './movimientos.interceptor';
import { MovimientosService } from './movimientos.service';
import { sanitizar } from './sanitizar';

const ID = '11111111-2222-3333-4444-555555555555';

function correr(
  metodo: string,
  ruta: string,
  cuerpo: unknown,
  next: CallHandler,
) {
  const registrar = jest.fn().mockResolvedValue(undefined);
  const servicio = {
    registrar,
    fotoPrevia: jest
      .fn()
      .mockResolvedValue({ nombre: 'Bota', precioPublico: 100 }),
  } as unknown as MovimientosService;
  const ctx = {
    switchToHttp: () => ({
      getRequest: () => ({
        method: metodo,
        originalUrl: ruta,
        body: cuerpo,
        headers: {},
        dispositivo: { id: 'd1', nombre: 'Caja' },
      }),
      getResponse: () => ({ statusCode: 200 }),
    }),
  } as unknown as ExecutionContext;
  const resultado = firstValueFrom(
    new MovimientosInterceptor(servicio).intercept(ctx, next),
  );
  return { resultado, registrar };
}

describe('historial de movimientos', () => {
  it('describe las rutas en español', () => {
    expect(describir('DELETE', `/ventas/${ID}`)).toEqual({
      recurso: 'venta',
      accion: 'eliminar',
      recursoId: ID,
    });
    expect(describir('POST', `/apartados/${ID}/abonos`).accion).toBe('abonar');
    expect(describir('DELETE', `/auth/dispositivos/${ID}`).recurso).toBe(
      'dispositivo',
    );
    expect(
      resumir(describir('PUT', `/zapatos/${ID}`), {
        nombre: 'Bota',
        modelo: '90',
      }),
    ).toBe('editar · zapato: Bota 90');
  });

  it('nunca guarda contraseñas ni tokens', () => {
    const s = JSON.stringify(
      sanitizar({
        contrasena: 'a1',
        claveDueno: 'b2',
        x: { token: 'c3' },
        usuario: 'tienda',
      }),
    );
    expect(s).not.toMatch(/a1|b2|c3/);
    expect(s).toContain('tienda');
  });

  it('oculta cualquier campo de las peticiones de acceso', () => {
    // Lo que mandan login, verificación, recuperación, cambio de clave y cuentas.
    const cuerpo = {
      contrasena: 'v1',
      actual: 'v2',
      nueva: 'v3',
      claveNueva: 'v4',
      claveDueno: 'v5',
      codigo: 'v6',
      desafio: 'v7',
      confianza: 'v8',
      codigoBarras: 'visible',
    };
    const s = JSON.stringify(sanitizar(cuerpo));
    expect(s).not.toMatch(/v[1-8]"/);
    expect(s).toContain('visible');
  });

  it('guarda quién, antes y después', async () => {
    const c = correr(
      'PUT',
      `/zapatos/${ID}`,
      { precioPublico: 120 },
      { handle: () => of({ nombre: 'Bota', precioPublico: 120 }) },
    );
    await c.resultado;
    expect(c.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        dispositivoNombre: 'Caja',
        accion: 'editar',
        ok: true,
        antes: { nombre: 'Bota', precioPublico: 100 },
        despues: { nombre: 'Bota', precioPublico: 120 },
      }),
    );
  });

  it('también guarda los errores y los vuelve a lanzar', async () => {
    const c = correr('DELETE', `/ventas/${ID}`, undefined, {
      handle: () => throwError(() => new NotFoundException('No existe')),
    });
    await expect(c.resultado).rejects.toThrow('No existe');
    expect(c.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ ok: false, codigo: 404 }),
    );
  });

  it('no registra lecturas ni el MCP', async () => {
    for (const [m, r] of [
      ['GET', '/ventas'],
      ['POST', '/mcp'],
    ]) {
      const c = correr(m, r, {}, { handle: () => of(1) });
      await c.resultado;
      expect(c.registrar).not.toHaveBeenCalled();
    }
  });
});
