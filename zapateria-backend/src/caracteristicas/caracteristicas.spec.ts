/* eslint-disable @typescript-eslint/require-await */
import {
  buscarOpciones,
  extraerCriterios,
  FilaCatalogo,
} from '../whatsapp/catalogo';
import {
  caracteristicaDe,
  Clasificador,
  ClasificadorConRespaldo,
  interpretarCaracteristicas,
  limpiarCaracteristicas,
  SinCreditos,
} from './caracteristicas';
import { CaracteristicasService } from './caracteristicas.service';

const fila = (
  id: string,
  nombre: string,
  caracteristicas: string[],
): FilaCatalogo => ({
  zapatoId: id,
  nombre,
  modelo: '1',
  categoria: 'Zapato',
  foto: null,
  precioBase: 300,
  rangos: [],
  color: 'Negro',
  talla: 27,
  cantidad: 2,
  caracteristicas,
});

const DIEZ = [
  'informal',
  'trabajo',
  'descanso',
  'diario',
  'casual',
  'cerrado',
  'plano',
  'ligero',
  'resistente',
  'piel',
];

describe('características de los calzados', () => {
  it('entiende trabajo, baño y descanso en lo que pide el cliente', () => {
    expect(extraerCriterios('zapatos de trabajo', []).caracteristica).toBe(
      'trabajo',
    );
    expect(extraerCriterios('algo para la regadera', []).caracteristica).toBe(
      'bano',
    );
    expect(extraerCriterios('para descansar en casa', []).caracteristica).toBe(
      'descanso',
    );
    expect(caracteristicaDe(['hola'])).toBeNull();
  });

  it('solo acepta claves de la lista y no mezcla formal con informal', () => {
    expect(
      limpiarCaracteristicas([
        'Trabajo',
        'inventada',
        'trabajo',
        3,
        'formal',
        'informal',
      ]),
    ).toEqual(['trabajo', 'formal']);
    expect(limpiarCaracteristicas('x')).toEqual([]);
  });

  it('quita las etiquetas contradictorias (pantufla con tacón y agujetas)', () => {
    const r = limpiarCaracteristicas([
      'informal',
      'descanso',
      'plano',
      'cerrado',
      'tacon',
      'abierto',
      'agujetas',
      'velcro',
      'fresco',
      'abrigador',
      'piel',
      'textil',
      'hule',
    ]);
    expect(r).toEqual([
      'informal',
      'descanso',
      'plano',
      'cerrado',
      'agujetas',
      'fresco',
      'piel',
      'textil',
    ]);
  });

  it('lee el JSON aunque venga envuelto en texto', () => {
    expect(
      interpretarCaracteristicas(
        'Claro: ```json\n{"caracteristicas":["formal","tacon"]}\n```',
      ),
    ).toEqual(['formal', 'tacon']);
    expect(interpretarCaracteristicas('nada')).toEqual([]);
  });

  it('ofrece primero lo marcado y no deja sin opciones si nadie lo tiene', () => {
    const c = extraerCriterios('zapato de trabajo', []);
    const con = [
      fila('a', 'Mocasín', ['diario']),
      fila('b', 'Borrego', ['trabajo']),
    ];
    expect(buscarOpciones(c, con).opciones.map((o) => o.zapatoId)).toEqual([
      'b',
    ]);
    const sin = [fila('a', 'Mocasín', []), fila('b', 'Borrego', [])];
    expect(buscarOpciones(c, sin).opciones.length).toBe(2);
  });

  const armar = (clasificador: Clasificador) => {
    const guardados: Record<string, string[]> = {};
    const lista = [
      { id: 'z1', nombre: 'Bota', modelo: '9', foto: '', categoria: null },
      { id: 'z2', nombre: 'Corta', modelo: '8', foto: '', categoria: null },
      { id: 'z3', nombre: 'Otra', modelo: '7', foto: '', categoria: null },
    ];
    const repo = {
      find: async () => lista,
      findOne: async () => lista[0],
      update: async (id: string, d: { caracteristicas: string[] }) => {
        guardados[id] = d.caracteristicas;
      },
    };
    const s = new CaracteristicasService(repo as never);
    s.clasificador = clasificador;
    return { s, guardados };
  };

  it('guarda solo las que llegan a 10 características', async () => {
    const { s, guardados } = armar({
      hayCreditos: async () => true,
      clasificar: async (d) => (d.nombre === 'Bota' ? DIEZ : DIEZ.slice(0, 4)),
    });
    const r = await s.clasificar();
    expect(r.hechos).toBe(1);
    expect(r.fallidos).toBe(2);
    expect(Object.keys(guardados)).toEqual(['z1']);
  });

  it('se detiene cuando se acaban los créditos y avisa cuántos quedan', async () => {
    let n = 0;
    const { s } = armar({
      hayCreditos: async () => true,
      clasificar: async () => {
        if (++n === 2) throw new SinCreditos('429');
        return DIEZ;
      },
    });
    expect(await s.clasificar()).toEqual({
      hechos: 1,
      fallidos: 0,
      pendientes: 2,
      motivo: 'sin_creditos',
    });
  });

  it('sin créditos desde el inicio no gasta nada, y al dar de alta no falla', async () => {
    let llamadas = 0;
    const { s } = armar({
      hayCreditos: async () => false,
      clasificar: async () => {
        llamadas++;
        return DIEZ;
      },
    });
    expect((await s.clasificar()).motivo).toBe('sin_creditos');
    await s.alDarDeAlta('z1');
    expect(llamadas).toBe(0);
  });
});

describe('respaldo cuando se acaba OpenRouter', () => {
  it('pasa a OpenAI sin perder el calzado y ya no vuelve a OpenRouter', async () => {
    let principal = 0;
    let respaldo = 0;
    const c = new ClasificadorConRespaldo(
      {
        hayCreditos: async () => true,
        clasificar: async () => {
          principal++;
          throw new SinCreditos('429');
        },
      },
      {
        hayCreditos: async () => true,
        clasificar: async () => {
          respaldo++;
          return DIEZ;
        },
      },
    );
    const d = { nombre: 'a', modelo: '1', categoria: null };
    expect(await c.clasificar(d)).toEqual(DIEZ);
    expect(await c.clasificar(d)).toEqual(DIEZ);
    expect([principal, respaldo]).toEqual([1, 2]);
    expect(await c.hayCreditos()).toBe(true);
  });
});

describe('niña o niño en la búsqueda', () => {
  const infantil = (
    id: string,
    nombre: string,
    car: string[],
  ): FilaCatalogo => ({
    ...fila(id, nombre, car),
    talla: 19,
  });
  const c = extraerCriterios('zapatos para niña', []);

  it('no mezcla: ofrece lo marcado niña o unisex y deja fuera lo de niño y lo sin marca', () => {
    const filas = [
      infantil('a', 'Moño', ['nina']),
      infantil('b', 'Carros', ['nino']),
      infantil('c', 'Escolar', ['unisex']),
      infantil('d', 'Sin marca', []),
    ];
    const ids = buscarOpciones(c, filas)
      .opciones.map((o) => o.zapatoId)
      .sort();
    expect(ids).toEqual(['a', 'c']);
  });

  it('si nadie está marcado, recurre a los que no tienen marca', () => {
    const filas = [
      infantil('d', 'Sin marca', []),
      infantil('b', 'Carros', ['nino']),
    ];
    expect(buscarOpciones(c, filas).opciones.map((o) => o.zapatoId)).toEqual([
      'd',
    ]);
  });
});
