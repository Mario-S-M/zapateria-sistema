/** Fin efectivo de un rango: si termina en talla entera incluye su media ("18-21" cubre 21.5). */
function finEfectivo(r: any): number {
  const fin = Number(r.medidaFin);
  return Number.isInteger(fin) ? fin + 0.5 : fin;
}

/**
 * Precio público de un zapato para una talla (misma regla que la app):
 * el rango que contiene la talla; si cae en el hueco entre dos rangos, el de abajo;
 * por debajo del primero o por encima del último, el precio base.
 */
export function precioParaTalla(zapato: any, talla?: number): number {
  const base = Number(zapato.precioPublico);
  if (talla === undefined || !Array.isArray(zapato.precioRangos) || zapato.precioRangos.length === 0) return base;
  const rangos: any[] = zapato.precioRangos;
  const dentro = rangos.find((r) => talla >= Number(r.medidaInicio) && talla <= finEfectivo(r));
  if (dentro) return Number(dentro.precioPublico);
  const abajo = rangos
    .filter((r) => finEfectivo(r) < talla)
    .sort((a, b) => finEfectivo(b) - finEfectivo(a))[0];
  const haySiguiente = rangos.some((r) => Number(r.medidaInicio) > talla);
  return abajo && haySiguiente ? Number(abajo.precioPublico) : base;
}

/**
 * Tallas del zapato de `inicio` a `fin`. Con paso 0.5 (por defecto) la talla final incluye
 * su media: 18 a 21 → 18, 18.5 … 21, 21.5. Con paso 1 solo tallas enteras.
 */
export function tallasDelRango(inicio: number, fin: number, paso = 0.5): number[] {
  const tope = paso < 1 ? fin + 0.5 : fin;
  const out: number[] = [];
  for (let t = inicio; t <= tope + 1e-9; t += paso) out.push(Math.round(t * 10) / 10);
  return out;
}
