import { precioParaTalla, RangoPrecio } from '../publicacion/ficha';
import { sinAcentos } from './consulta';
import { caracteristicaDe } from '../caracteristicas/caracteristicas';

/** Una existencia del inventario con los datos del calzado (una fila por color y talla). */
export interface FilaCatalogo {
  zapatoId: string;
  nombre: string;
  modelo: string;
  categoria: string | null;
  foto: string | null;
  precioBase: number;
  rangos: RangoPrecio[];
  color: string | null;
  talla: number;
  cantidad: number;
  /** Características (trabajo, formal, baño…), propuestas con IA. */
  caracteristicas?: string[];
}

/** Lo que el cliente busca. Todo es opcional; se toma de su texto o de una foto. */
export interface Criterios {
  /** Clave de TIPOS: «bota», «tenis», «sandalia»… */
  tipo: string | null;
  /** Raíz del color buscado («negr» para negro o negra). */
  color: string | null;
  /** Como lo escribió el cliente, para repetírselo («negra»). */
  colorTexto: string | null;
  talla: number | null;
  /** A quién va dirigido; se deduce de las tallas porque el inventario no tiene ese dato. */
  publico: Publico | null;
  /** Para qué lo quiere: clave de CARACTERISTICAS («trabajo», «fiesta»…). */
  caracteristica?: string | null;
  /** Para niña o para niño; solo aplica al calzado infantil. */
  genero?: Genero | null;
}

export type Genero = 'nina' | 'nino';
export type Publico = 'dama' | 'caballero' | 'infantil';

/**
 * El inventario no dice si un calzado es de dama, caballero o niños, pero las tallas (en cm)
 * lo delatan: infantil llega hasta 21.5; dama tiene tallas de 22 a 27 y no empieza en 26;
 * caballero llega a 27.5 o más. Es una deducción, no un dato.
 */
export function esDelPublico(tallas: number[], publico: Publico): boolean {
  if (!tallas.length) return false;
  const min = Math.min(...tallas);
  const max = Math.max(...tallas);
  switch (publico) {
    case 'infantil':
      return min <= 21.5;
    case 'dama':
      return max >= 22 && min <= 27 && min < 26;
    case 'caballero':
      return max >= 27.5;
  }
}

/** «Niños» a secas puede ser de ambos, por eso no cuenta: se le pregunta al cliente. */
const GENERO_PALABRAS: Record<string, Genero> = {
  nina: 'nina',
  ninas: 'nina',
  nena: 'nina',
  nenas: 'nina',
  ninita: 'nina',
  princesa: 'nina',
  nino: 'nino',
  nene: 'nino',
  ninito: 'nino',
};

const PUBLICO_PALABRAS: Record<string, Publico> = {
  dama: 'dama',
  damas: 'dama',
  mujer: 'dama',
  mujeres: 'dama',
  senora: 'dama',
  senorita: 'dama',
  caballero: 'caballero',
  caballeros: 'caballero',
  hombre: 'caballero',
  hombres: 'caballero',
  nina: 'infantil',
  ninas: 'infantil',
  nino: 'infantil',
  ninos: 'infantil',
  nena: 'infantil',
  infantil: 'infantil',
  infantiles: 'infantil',
  bebe: 'infantil',
};

export interface Opcion {
  zapatoId: string;
  titulo: string;
  foto: string | null;
  colores: string[];
  tallas: number[];
  /** Precio de la talla pedida o, sin ella, el más bajo. */
  precio: number;
  /** true si tiene la talla pedida (en el color pedido, si lo hay). */
  conTalla: boolean;
}

export interface Resultado {
  /**
   * 0 = coincide con todo; 1 = sin el color; 2 = sin la talla; 3 = solo el tipo;
   * -1 = no hay nada parecido.
   */
  nivel: 0 | 1 | 2 | 3 | -1;
  opciones: Opcion[];
  /** Cuántos coinciden en total (puede ser más que las opciones que se muestran). */
  total: number;
  /** Desde qué posición de las coincidencias se muestran (0 = las primeras). */
  desde?: number;
  /** Si son opciones distintas a lo pedido (otro color, tallas cercanas…): cuál. */
  alternativa?: 'otro_color' | 'cerca' | 'otras_tallas';
}

interface Tipo {
  clave: string;
  /** Palabras con las que lo nombra el cliente. */
  palabras: string[];
  /** Categorías del inventario (sin acentos ni mayúsculas) que cuentan como este tipo. */
  categorias: string[];
  /** Palabras del nombre del calzado que también lo hacen de este tipo. */
  enNombre: string[];
}

/** El orden importa: «bota de plástico» se revisa antes que «bota». */
export const TIPOS: Tipo[] = [
  {
    clave: 'bota de plástico',
    palabras: ['plastico'],
    categorias: ['bota de plastico'],
    enNombre: ['plastico'],
  },
  {
    clave: 'bota',
    palabras: ['bota', 'botas', 'botin', 'botines', 'botita', 'botitas'],
    categorias: ['bota', 'bota de plastico'],
    enNombre: ['bota', 'botin', 'botines'],
  },
  {
    clave: 'tenis',
    palabras: ['tenis', 'tennis'],
    categorias: ['tennis'],
    enNombre: ['tenis', 'tennis'],
  },
  {
    clave: 'deportivo',
    palabras: ['deportivo', 'deportivos', 'deportiva', 'deportivas'],
    categorias: ['deportivo', 'tennis'],
    enNombre: ['deportivo'],
  },
  {
    clave: 'sandalia',
    palabras: ['sandalia', 'sandalias', 'chancla', 'chanclas', 'chancleta'],
    categorias: ['sandalia'],
    enNombre: ['sandalia', 'chancla'],
  },
  {
    clave: 'huarache',
    palabras: ['huarache', 'huaraches'],
    categorias: ['huarache'],
    enNombre: ['huarache'],
  },
  {
    clave: 'pantufla',
    palabras: ['pantufla', 'pantuflas'],
    categorias: ['pantufla'],
    enNombre: ['pantufla'],
  },
  {
    clave: 'escolar',
    palabras: ['escolar', 'escolares', 'colegial'],
    categorias: ['escolar'],
    enNombre: ['escolar'],
  },
  {
    clave: 'formal',
    // Incluye la ocasión («fiesta», «vestido», «boda») y el calzado de vestir de dama.
    palabras: [
      'formal',
      'formales',
      'vestir',
      'fiesta',
      'fiestas',
      'vestido',
      'vestidos',
      'elegante',
      'elegantes',
      'boda',
      'graduacion',
      'gala',
      'tacon',
      'tacones',
      'zapatilla',
      'zapatillas',
      'flats',
      'balerina',
      'balerinas',
    ],
    categorias: ['formal'],
    enNombre: [],
  },
  {
    clave: 'casual',
    palabras: ['casual', 'casuales'],
    categorias: ['casual'],
    enNombre: [],
  },
];

/** «negra», «negro» y «negros» comparten raíz. */
export const raiz = (p: string) =>
  sinAcentos(p)
    .replace(/[^a-z]/g, '')
    .replace(/(es|s)$/, '')
    .replace(/[aeo]$/, '');

const aDecimales = (t: string) =>
  t.replace(/(\d{1,2})\s*(?:y\s*)?(?:1\/2|medio)\b/g, '$1.5');

/** Raíces de los colores del inventario («cafe/beige» → caf, beig). */
function raicesDeColores(colores: string[]): Set<string> {
  const r = new Set<string>();
  for (const c of colores) {
    for (const parte of sinAcentos(c).split(/[^a-z]+/)) {
      const x = raiz(parte);
      if (x.length >= 3) r.add(x);
    }
  }
  return r;
}

/** Lee tipo, color y talla de lo que escribió el cliente. */
export function extraerCriterios(
  texto: string,
  coloresDelCatalogo: string[],
): Criterios {
  const n = aDecimales(sinAcentos(texto)).replace(',', '.');
  const palabras = n.split(/[^a-z]+/).filter(Boolean);
  const tipo = TIPOS.find((t) => t.palabras.some((p) => palabras.includes(p)));

  const raices = raicesDeColores(coloresDelCatalogo);
  let color: string | null = null;
  let colorTexto: string | null = null;
  for (const p of palabras) {
    const x = raiz(p);
    if (x.length >= 3 && raices.has(x)) {
      color = x;
      colorTexto = p;
      break;
    }
  }

  const numero = [...n.matchAll(/\b(\d{1,2}(?:\.5)?)\b/g)]
    .map((m) => Number(m[1]))
    .find((v) => v >= 1 && v <= 45);

  const publico =
    palabras.map((p) => PUBLICO_PALABRAS[p]).find((x) => !!x) ?? null;

  return {
    tipo: tipo?.clave ?? null,
    color,
    colorTexto,
    talla: numero ?? null,
    publico,
    caracteristica: caracteristicaDe(palabras),
    genero: palabras.map((p) => GENERO_PALABRAS[p]).find((x) => !!x) ?? null,
  };
}

/** El nombre del color del inventario que corresponde a una raíz («negr» → «Negro/Gris»). */
export function colorDe(
  colores: string[],
  color: string | null,
): string | null {
  if (!color) return null;
  return (
    colores.find((c) =>
      sinAcentos(c)
        .split(/[^a-z]+/)
        .some((p) => raiz(p) === color),
    ) ?? null
  );
}

/** Solo se trata como búsqueda abierta si dice qué tipo o qué color quiere. */
export const hayBusqueda = (c: Criterios) =>
  !!(c.tipo || c.color || c.publico || c.caracteristica);

const esDelTipo = (f: FilaCatalogo, clave: string): boolean => {
  const tipo = TIPOS.find((t) => t.clave === clave);
  if (!tipo) return false;
  const cat = sinAcentos(f.categoria ?? '');
  if (tipo.categorias.includes(cat)) return true;
  const nombre = sinAcentos(f.nombre).split(/[^a-z]+/);
  return tipo.enNombre.some((p) => nombre.includes(p));
};

const colorCoincide = (f: FilaCatalogo, color: string): boolean =>
  !!f.color &&
  sinAcentos(f.color)
    .split(/[^a-z]+/)
    .some((p) => raiz(p) === color);

/**
 * Busca opciones con existencia. Si no hay nada que cumpla todo, va soltando un criterio a la
 * vez (primero el color, luego la talla) para ofrecer algo parecido en lugar de «no hay».
 */
export function buscarOpciones(
  c: Criterios,
  filas: FilaCatalogo[],
  max = 3,
  desde = 0,
): Resultado {
  const conStock = filas.filter((f) => f.cantidad > 0);
  // El público (dama, caballero, niños) se mantiene en todos los niveles: no se relaja.
  const tallasPorZapato = new Map<string, number[]>();
  for (const f of conStock) {
    tallasPorZapato.set(f.zapatoId, [
      ...(tallasPorZapato.get(f.zapatoId) ?? []),
      f.talla,
    ]);
  }
  const delPublico = c.publico
    ? conStock.filter((f) =>
        esDelPublico(tallasPorZapato.get(f.zapatoId) ?? [], c.publico!),
      )
    : conStock;
  // Niña o niño: solo lo marcado para ese género (o unisex). Lo que no tiene marca de género
  // solo se ofrece si no hay nada marcado, para no mezclar modelos de niño con los de niña.
  const GENEROS = ['dama', 'caballero', 'nina', 'nino', 'unisex'];
  let delGenero = delPublico;
  if (c.genero) {
    const marcados = delPublico.filter((f) => {
      const t = f.caracteristicas ?? [];
      return t.includes(c.genero!) || t.includes('unisex');
    });
    delGenero = marcados.length
      ? marcados
      : delPublico.filter(
          (f) => !(f.caracteristicas ?? []).some((x) => GENEROS.includes(x)),
        );
  }
  let delTipo = c.tipo
    ? delGenero.filter((f) => esDelTipo(f, c.tipo!))
    : delGenero;
  // La característica (trabajo, formal, baño…) afina lo que ya hay; si ninguno la tiene marcada, no estorba.
  if (c.caracteristica) {
    const conCaracteristica = (c.tipo ? delTipo : delGenero).filter((f) =>
      f.caracteristicas?.includes(c.caracteristica!),
    );
    if (conCaracteristica.length) delTipo = conCaracteristica;
  }

  const niveles: {
    nivel: 0 | 1 | 2 | 3;
    filas: FilaCatalogo[];
    vale: boolean;
  }[] = [
    {
      nivel: 0,
      vale: true,
      filas: delTipo.filter(
        (f) =>
          (!c.color || colorCoincide(f, c.color)) &&
          (c.talla === null || f.talla === c.talla),
      ),
    },
    {
      nivel: 1,
      vale: !!c.color && c.talla !== null,
      filas: delTipo.filter((f) => c.talla === null || f.talla === c.talla),
    },
    {
      nivel: 2,
      vale: !!c.color && c.talla !== null,
      filas: delTipo.filter((f) => !c.color || colorCoincide(f, c.color)),
    },
    {
      nivel: 3,
      vale: !!(c.tipo || c.publico || c.caracteristica),
      filas: delTipo,
    },
  ];

  for (const n of niveles) {
    if (!n.vale || !n.filas.length) continue;
    // Si no se pidió ni color ni talla, es la búsqueda por tipo (nivel 0).
    const porZapato = new Map<string, FilaCatalogo[]>();
    for (const f of n.filas) {
      porZapato.set(f.zapatoId, [...(porZapato.get(f.zapatoId) ?? []), f]);
    }
    const ordenados = [...porZapato.values()].sort(
      (a, b) =>
        b.reduce((s, f) => s + f.cantidad, 0) -
          a.reduce((s, f) => s + f.cantidad, 0) ||
        a[0].nombre.localeCompare(b[0].nombre),
    );
    const opciones = ordenados.slice(desde, desde + max).map((rows) =>
      aOpcion(
        rows[0],
        filas.filter((f) => f.zapatoId === rows[0].zapatoId && f.cantidad > 0),
        c,
      ),
    );
    return { nivel: n.nivel, opciones, total: ordenados.length, desde };
  }
  return { nivel: -1, opciones: [], total: 0 };
}

/**
 * Cuando ya se mostró todo lo que coincide, en lugar de dejar al cliente sin nada se buscan
 * alternativas parecidas, sin repetir lo ya visto: otros colores, tallas cercanas, otras tallas.
 */
export function buscarAlternativas(
  c: Criterios,
  filas: FilaCatalogo[],
  vistas: string[],
  max = 3,
): Resultado {
  // Con género pedido, las alternativas solo incluyen lo marcado para ese género o unisex:
  // lo que no tiene marca no se ofrece para no mezclar niña con niño.
  const delGenero = (f: FilaCatalogo) =>
    !c.genero ||
    !!f.caracteristicas?.includes(c.genero) ||
    !!f.caracteristicas?.includes('unisex');
  const sinVistas = filas.filter(
    (f) => !vistas.includes(f.zapatoId) && delGenero(f),
  );
  const intentos: {
    alternativa: 'otro_color' | 'cerca' | 'otras_tallas';
    criterios: Criterios;
    filas: FilaCatalogo[];
  }[] = [];
  if (c.color) {
    intentos.push({
      alternativa: 'otro_color',
      criterios: { ...c, color: null, colorTexto: null },
      filas: sinVistas,
    });
  }
  if (c.talla !== null) {
    const cercanas = new Set(
      sinVistas
        .filter((f) => f.cantidad > 0 && Math.abs(f.talla - c.talla!) <= 1)
        .map((f) => f.zapatoId),
    );
    intentos.push({
      alternativa: 'cerca',
      criterios: { ...c, talla: null, color: null, colorTexto: null },
      filas: sinVistas.filter((f) => cercanas.has(f.zapatoId)),
    });
    intentos.push({
      alternativa: 'otras_tallas',
      criterios: { ...c, talla: null, color: null, colorTexto: null },
      filas: sinVistas,
    });
  }
  for (const i of intentos) {
    const r = buscarOpciones(i.criterios, i.filas, max);
    // Solo coincidencias exactas del criterio ya relajado (sin que la búsqueda relaje más).
    if (r.nivel === 0 && r.opciones.length) {
      return { ...r, alternativa: i.alternativa };
    }
  }
  return { nivel: -1, opciones: [], total: 0 };
}

/** Opciones de unos calzados ya identificados por su nombre (varios con el mismo nombre). */
export function opcionesDeZapatos(
  ids: string[],
  filas: FilaCatalogo[],
  max = 3,
): Resultado {
  const sinCriterios: Criterios = {
    tipo: null,
    color: null,
    colorTexto: null,
    talla: null,
    publico: null,
  };
  const conStock = filas.filter(
    (f) => f.cantidad > 0 && ids.includes(f.zapatoId),
  );
  const vistos = [...new Set(conStock.map((f) => f.zapatoId))];
  const opciones = vistos.slice(0, max).map((id) =>
    aOpcion(
      conStock.find((f) => f.zapatoId === id)!,
      conStock.filter((f) => f.zapatoId === id),
      sinCriterios,
    ),
  );
  return { nivel: opciones.length ? 0 : -1, opciones, total: vistos.length };
}

function aOpcion(f: FilaCatalogo, todas: FilaCatalogo[], c: Criterios): Opcion {
  const tallas = [...new Set(todas.map((x) => x.talla))].sort((a, b) => a - b);
  const colores = [
    ...new Set(
      todas
        .filter((x) => !c.color || colorCoincide(x, c.color))
        .map((x) => x.color)
        .filter((x): x is string => !!x),
    ),
  ];
  const todosLosColores = [
    ...new Set(todas.map((x) => x.color).filter((x): x is string => !!x)),
  ];
  const conTalla =
    c.talla !== null &&
    todas.some(
      (x) => x.talla === c.talla && (!c.color || colorCoincide(x, c.color)),
    );
  const talla = conTalla ? c.talla! : tallas[0];
  return {
    zapatoId: f.zapatoId,
    titulo: `${f.nombre} ${f.modelo}`.trim(),
    foto: f.foto,
    colores: colores.length ? colores : todosLosColores,
    tallas,
    precio: precioParaTalla(talla, f.rangos, f.precioBase),
    conTalla,
  };
}
