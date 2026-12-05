import { BorradoresAutoService } from './borradores-auto.service';

function armar(cuota: number, zapatos: number, falla: string[] = []) {
  const creados = new Set<string>();
  const eliminados: string[] = [];
  let restantes = cuota;
  const publicaciones = {
    resumen: () =>
      Promise.resolve(
        Array.from({ length: zapatos }, (_, i) => ({
          zapatoId: `z${i}`,
          nombre: `z${i}`,
          stock: zapatos - i,
          fotos: ['uploads/zapatos/a.jpg'],
          publicacion: creados.has(`z${i}`) ? {} : null,
        })),
      ),
    crear: (z: string) => {
      creados.add(z);
      return Promise.resolve({ id: z });
    },
    generar: (id: string) => {
      restantes--;
      return falla.includes(id)
        ? Promise.reject(new Error('sin servicio'))
        : Promise.resolve({});
    },
    eliminar: (id: string) => {
      creados.delete(id);
      eliminados.push(id);
      return Promise.resolve();
    },
  };
  const registrar = jest.fn().mockResolvedValue(undefined);
  const servicio = new BorradoresAutoService(
    publicaciones as never,
    { cuota: () => Promise.resolve({ restantes }) } as never,
    { registrar } as never,
  );
  servicio.pausaMs = 0;
  return { servicio, creados, eliminados, registrar };
}

describe('borradores automáticos', () => {
  beforeEach(() => (process.env.BORRADORES_AUTO = 'true'));
  afterEach(() => {
    delete process.env.BORRADORES_AUTO;
    delete process.env.IA_RESERVA;
  });

  it('prepara hasta agotar la cuota y lo anota en el historial', async () => {
    const t = armar(3, 10);
    expect(await t.servicio.revisar()).toBe(3);
    expect([...t.creados]).toEqual(['z0', 'z1', 'z2']);
    expect(t.registrar).toHaveBeenCalledTimes(1);
  });

  it('respeta la reserva para uso manual', async () => {
    process.env.IA_RESERVA = '2';
    expect(await armar(5, 10).servicio.revisar()).toBe(3);
  });

  it('no deja borradores vacíos ni reintenta lo que falló', async () => {
    const t = armar(10, 3, ['z0']);
    expect(await t.servicio.revisar()).toBe(2);
    expect(t.eliminados).toEqual(['z0']);
  });

  it('se detiene tras tres fallos seguidos', async () => {
    const t = armar(50, 10, ['z0', 'z1', 'z2', 'z3']);
    expect(await t.servicio.revisar()).toBe(0);
    expect(t.eliminados).toHaveLength(3);
  });

  it('apagado no hace nada', async () => {
    delete process.env.BORRADORES_AUTO;
    expect(await armar(5, 5).servicio.revisar()).toBe(0);
  });
});
