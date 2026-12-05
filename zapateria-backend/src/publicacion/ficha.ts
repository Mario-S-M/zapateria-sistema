/**
 * Datos duros de una publicación (tallas, colores, precios). Salen del inventario,
 * nunca de la IA, para que no se publique algo que no existe.
 */
export interface RangoPrecio {
  medidaInicio: number;
  medidaFin: number;
  precioPublico: number;
}

export interface LineaStock {
  talla: number;
  cantidad: number;
  color?: string | null;
}

export interface Ficha {
  tallas: number[];
  colores: string[];
  stock: number;
  /** Precio sugerido: el más bajo entre las tallas con existencia. */
  precio: number;
  precios: { precio: number; tallas: number[] }[];
  /** Existencias por color; `color` es null cuando el inventario no lo distingue. */
  porColor: {
    color: string | null;
    tallas: { talla: number; cantidad: number }[];
  }[];
}

const finEfectivo = (r: RangoPrecio) =>
  Number.isInteger(r.medidaFin) ? r.medidaFin + 0.5 : r.medidaFin;

/** Misma regla que `ZapatoModel._rangoPara` en la app. */
export function precioParaTalla(
  talla: number,
  rangos: RangoPrecio[],
  precioBase: number,
): number {
  const exacto = rangos.find(
    (r) => talla >= r.medidaInicio && talla <= finEfectivo(r),
  );
  if (exacto) return exacto.precioPublico;
  const abajo = rangos
    .filter((r) => finEfectivo(r) < talla)
    .sort((a, b) => finEfectivo(b) - finEfectivo(a))[0];
  if (abajo && rangos.some((r) => r.medidaInicio > talla)) {
    return abajo.precioPublico;
  }
  return precioBase;
}

export function armarFicha(
  inventario: LineaStock[],
  rangos: RangoPrecio[],
  precioBase: number,
): Ficha {
  const conStock = inventario.filter((l) => l.cantidad > 0);
  const tallas = [...new Set(conStock.map((l) => l.talla))].sort(
    (a, b) => a - b,
  );
  const colores = [
    ...new Set(conStock.map((l) => l.color).filter((c): c is string => !!c)),
  ].sort();

  const porPrecio = new Map<number, number[]>();
  for (const talla of tallas) {
    const precio = precioParaTalla(talla, rangos, precioBase);
    porPrecio.set(precio, [...(porPrecio.get(precio) ?? []), talla]);
  }
  const precios = [...porPrecio]
    .map(([precio, t]) => ({ precio, tallas: t }))
    .sort((a, b) => a.precio - b.precio);

  const porColor = [...new Set(conStock.map((l) => l.color ?? null))]
    .sort((a, b) => (a ?? '').localeCompare(b ?? ''))
    .map((color) => ({
      color,
      tallas: conStock
        .filter((l) => (l.color ?? null) === color)
        .map((l) => ({ talla: l.talla, cantidad: l.cantidad }))
        .sort((a, b) => a.talla - b.talla),
    }));

  return {
    porColor,
    tallas,
    colores,
    stock: conStock.reduce((s, l) => s + l.cantidad, 0),
    precio: precios[0]?.precio ?? precioBase,
    precios,
  };
}

/** "13 a 19, 21": junta tallas seguidas (saltos de hasta un número) en un rango. */
export function resumirTallas(tallas: number[]): string {
  const tramos: number[][] = [];
  for (const t of [...tallas].sort((a, b) => a - b)) {
    const tramo = tramos[tramos.length - 1];
    if (tramo && t - tramo[tramo.length - 1] <= 1) tramo.push(t);
    else tramos.push([t]);
  }
  return tramos
    .map((x) => (x.length === 1 ? `${x[0]}` : `${x[0]} a ${x[x.length - 1]}`))
    .join(', ');
}

const sinAcentos = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

export const DIRECCION = 'Plan de Ayala 700, Centro histórico de Morelia';

/** Colores que se reconocen en un texto, sin importar género o número. */
const COLORES: Record<string, RegExp> = {
  negro: /\bnegr[oa]s?\b/,
  blanco: /\bblanc[oa]s?\b/,
  rojo: /\broj[oa]s?\b/,
  azul: /\bazul(es)?\b/,
  verde: /\bverdes?\b/,
  rosa: /\b(rosa|rosas|rosad[oa]s?)\b/,
  gris: /\bgris(es)?\b/,
  café: /\bcafes?\b/,
  beige: /\bbeige\b/,
  miel: /\bmiel\b/,
  morado: /\bmorad[oa]s?\b/,
  amarillo: /\bamarill[oa]s?\b/,
  naranja: /\b(naranja|anaranjad[oa])s?\b/,
  dorado: /\bdorad[oa]s?\b/,
  plateado: /\bplatead[oa]s?\b/,
};

/** Colores que el texto menciona y no están entre los que hay en existencia. */
export function coloresAjenos(texto: string, disponibles: string[]): string[] {
  const hay = sinAcentos(disponibles.join(' '));
  const dice = sinAcentos(texto);
  return Object.entries(COLORES)
    .filter(([, patron]) => patron.test(dice) && !patron.test(hay))
    .map(([nombre]) => nombre);
}

export function etiquetas(categoria?: string | null): string {
  const propia = sinAcentos(categoria ?? '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join('');
  return ['#ZapateriaLaProdigiosa', '#Morelia', propia && `#${propia}`]
    .filter(Boolean)
    .join(' ');
}

/** Cierre corto del anuncio. El detalle por color se confirma por mensaje. */
export function textoFicha(ficha: Ficha, categoria?: string | null): string {
  if (!ficha.tallas.length) return '';
  const lineas: string[] = [];
  if (ficha.colores.length) {
    lineas.push(`🎨 Colores: ${ficha.colores.join(', ')}`);
  }
  lineas.push(`📏 Tallas (MX): ${resumirTallas(ficha.tallas)}`);
  if (ficha.precios.length > 1) {
    for (const p of ficha.precios) {
      lineas.push(`💲 ${resumirTallas(p.tallas)}: $${p.precio}`);
    }
  }
  lineas.push('📩 Escríbenos tu talla y color para confirmar disponibilidad.');
  lineas.push(`📍 Visítanos: ${DIRECCION}`);
  lineas.push('', etiquetas(categoria));
  return lineas.join('\n');
}
