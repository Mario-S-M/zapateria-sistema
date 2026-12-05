import { ProgramacionService } from './programacion.service';
import { avisoQueRetiene, conFichaAlDia, proximoTurno } from './turnos';

// 10:05 de la mañana en México.
const DIEZ = new Date('2026-12-05T16:05:00Z');

function armar(publicaciones: object[], activa = true) {
  const ajuste = {
    id: 1,
    activa,
    horas: [10, 14],
    incluirSinRevisar: true,
    ultimoTurno: null,
  };
  const publicar = jest.fn((id: string) => {
    const p = publicaciones.find((x) => (x as { id: string }).id === id);
    Object.assign(p!, { redes: { facebook: {} } });
    return Promise.resolve({ resultados: [{ ok: true }] });
  });
  const zapatos = ['a', 'b', 'c'].map((id) => ({
    id,
    foto: 'uploads/x.jpg',
    precioPublico: 300,
    precioRangos: [],
  }));
  const inventario = zapatos.map((z, i) => ({
    zapatoId: z.id,
    talla: 25,
    cantidad: i + 1,
  }));
  const servicio = new ProgramacionService(
    {
      findOne: () => Promise.resolve(ajuste),
      save: () => Promise.resolve(),
    } as never,
    {
      find: () => Promise.resolve(publicaciones),
      update: () => Promise.resolve(),
    } as never,
    { find: () => Promise.resolve(zapatos) } as never,
    { find: () => Promise.resolve(inventario) } as never,
    { publicar } as never,
    { registrar: () => Promise.resolve() } as never,
  );
  return { servicio, publicar };
}

const anuncio = (
  id: string,
  estado: string,
  porVerificar: string[] | null,
) => ({
  id,
  zapatoId: id,
  estado,
  porVerificar,
  titulo: id,
  descripcion: 'x',
  precio: 300,
  redes: null,
});

describe('publicación programada', () => {
  const env = { ...process.env };
  beforeEach(() => {
    process.env.META_PAGE_ID = '1';
    process.env.META_PAGE_TOKEN = 't';
    process.env.PUBLIC_URL = 'https://x';
  });
  afterAll(() => (process.env = env));

  it('saca uno por turno, primero lo revisado', async () => {
    const t = armar([
      anuncio('c', 'borrador', ['material real']),
      anuncio('a', 'revisada', null),
    ]);
    expect(await t.servicio.revisar(DIEZ)).toBe(true);
    expect(await t.servicio.revisar(DIEZ)).toBe(false);
    expect(t.publicar.mock.calls.map((c) => c[0])).toEqual(['a']);
  });

  it('retiene lo que tiene avisos o nadie redactó', async () => {
    const t = armar([
      anuncio('a', 'borrador', [
        'El texto menciona rojo, que no está en existencia',
      ]),
      anuncio('b', 'borrador', null),
    ]);
    expect((await t.servicio.estado(DIEZ)).retenidos).toBe(2);
    expect(await t.servicio.revisar(DIEZ)).toBe(false);
  });

  it('apagada o fuera de hora no publica', async () => {
    const lista = [anuncio('a', 'revisada', null)];
    expect(await armar(lista, false).servicio.revisar(DIEZ)).toBe(false);
    const once = new Date('2026-12-05T17:05:00Z');
    expect(await armar(lista).servicio.revisar(once)).toBe(false);
  });

  it('calcula turnos y actualiza tallas sin tocar el texto', () => {
    expect(proximoTurno([14], null, DIEZ)?.toISOString()).toBe(
      '2026-12-05T20:00:00.000Z',
    );
    expect(conFichaAlDia('Bota.\n\n🎨 Colores: Rojo\n📏 13', '📏 14')).toBe(
      'Bota.\n\n📏 14',
    );
    expect(avisoQueRetiene(['Material real'])).toBe(false);
  });
});
