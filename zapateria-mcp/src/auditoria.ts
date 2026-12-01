import { tallasDelRango } from './precios.js';

export interface Problema { codigo: string; detalle: string }

/**
 * Revisa un zapato (con relaciones) contra su inventario y devuelve lo que le falta
 * o está desactualizado. `diasObsoleto`: días sin modificarse para marcarlo viejo.
 */
export function auditarZapato(z: any, inv: any[], diasObsoleto: number): Problema[] {
  const p: Problema[] = [];
  const fotos = new Set<string>([z.foto, ...(z.fotos ?? [])].filter(Boolean));
  if (fotos.size === 0) p.push({ codigo: 'SIN_FOTO', detalle: 'No tiene foto' });
  else if (fotos.size < 2) p.push({ codigo: 'POCAS_FOTOS', detalle: 'Solo tiene 1 foto' });

  const colores = (z.colores ?? []).map((c: any) => c.color).filter(Boolean);
  if (colores.length === 0) p.push({ codigo: 'SIN_COLORES', detalle: 'No tiene colores asignados' });
  if (!z.categoria && !z.categoriaId) p.push({ codigo: 'SIN_CATEGORIA', detalle: 'No tiene categoría' });
  if (!z.marca && !z.marcaId) p.push({ codigo: 'SIN_MARCA', detalle: 'No tiene marca' });

  const compra = Number(z.precioCompra), publico = Number(z.precioPublico);
  if (!(publico > 0)) p.push({ codigo: 'PRECIO_PUBLICO_0', detalle: 'Precio público en 0' });
  if (!(compra > 0)) p.push({ codigo: 'PRECIO_COMPRA_0', detalle: 'Precio de compra en 0' });
  if (publico > 0 && compra > 0 && publico <= compra) {
    p.push({ codigo: 'MARGEN_NEGATIVO', detalle: `Precio público (${publico}) ≤ compra (${compra})` });
  }

  const filas = inv.filter((i) => i.zapatoId === z.id);
  const total = filas.reduce((s, i) => s + Number(i.cantidad), 0);
  if (filas.length === 0) p.push({ codigo: 'SIN_INVENTARIO', detalle: 'No tiene inventario cargado' });
  else if (total === 0) p.push({ codigo: 'SIN_STOCK', detalle: 'Todas las tallas en 0' });

  // Tallas faltantes por color asignado
  // La media talla final (fin + 0.5) no se exige: los productos capturados antes de que la
  // talla final incluyera su media no la tienen y no es un faltante real.
  const esperadas = tallasDelRango(Number(z.medidaInicio), Number(z.medidaFin)).filter((t) => t <= Number(z.medidaFin));
  if (filas.length > 0) {
    for (const c of colores) {
      const tiene = new Set(filas.filter((i) => i.colorId === c.id).map((i) => Number(i.talla)));
      const faltan = esperadas.filter((t) => !tiene.has(t));
      if (faltan.length > 0 && faltan.length < esperadas.length) {
        p.push({ codigo: 'TALLAS_FALTANTES', detalle: `${c.nombre}: faltan ${faltan.join(', ')}` });
      } else if (faltan.length === esperadas.length) {
        p.push({ codigo: 'COLOR_SIN_INVENTARIO', detalle: `${c.nombre}: sin ninguna talla cargada` });
      }
    }
    const asignados = new Set(colores.map((c: any) => c.id));
    const huerfanos = new Set(filas.filter((i) => i.colorId && !asignados.has(i.colorId)).map((i) => i.colorId));
    if (huerfanos.size > 0) {
      p.push({ codigo: 'INVENTARIO_COLOR_NO_ASIGNADO', detalle: `${huerfanos.size} color(es) con inventario no asignado(s) al zapato` });
    }
  }

  const dias = (Date.now() - new Date(z.updatedAt).getTime()) / 86_400_000;
  if (dias > diasObsoleto) p.push({ codigo: 'DESACTUALIZADO', detalle: `Sin cambios hace ${Math.floor(dias)} días` });
  return p;
}
