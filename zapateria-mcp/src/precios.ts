/** Precio público de un zapato para una talla: primer rango que contiene la talla, si no el precio base. */
export function precioParaTalla(zapato: any, talla?: number): number {
  const base = Number(zapato.precioPublico);
  if (talla === undefined || !Array.isArray(zapato.precioRangos)) return base;
  const r = zapato.precioRangos.find(
    (x: any) => talla >= Number(x.medidaInicio) && talla <= Number(x.medidaFin),
  );
  return r ? Number(r.precioPublico) : base;
}

/** Tallas del rango [inicio, fin] cada `paso` (por defecto media talla). */
export function tallasDelRango(inicio: number, fin: number, paso = 0.5): number[] {
  const out: number[] = [];
  for (let t = inicio; t <= fin + 1e-9; t += paso) out.push(Math.round(t * 10) / 10);
  return out;
}
