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

export function textoFicha(ficha: Ficha): string {
  const lineas: string[] = [];
  const conColor = ficha.porColor.filter((c) => c.color);
  if (conColor.length) {
    lineas.push('Colores y tallas disponibles (MX):');
    for (const c of conColor) {
      lineas.push(`• ${c.color}: ${c.tallas.map((t) => t.talla).join(', ')}`);
    }
  } else if (ficha.tallas.length) {
    lineas.push(`Tallas disponibles (MX): ${ficha.tallas.join(', ')}`);
  }
  if (ficha.precios.length > 1) {
    lineas.push('Precio según talla:');
    for (const p of ficha.precios) {
      lineas.push(`• ${p.tallas.join(', ')}: $${p.precio}`);
    }
  }
  return lineas.join('\n');
}
