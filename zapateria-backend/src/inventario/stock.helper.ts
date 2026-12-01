import { ConflictException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { Color } from '../entities/color.entity';
import { Inventario } from '../entities/inventario.entity';
import { Zapato } from '../entities/zapato.entity';

/** Una línea de venta o apartado. Solo se controla stock si trae zapato, color y talla. */
export interface ItemStock {
  zapatoId?: string | null;
  colorId?: string | null;
  talla?: number | null;
  cantidad: number;
}

export interface Pedido {
  zapatoId: string;
  colorId: string;
  talla: number;
  cantidad: number;
}

export interface Faltante extends Pedido {
  disponibles: number;
  nombre?: string;
  color?: string;
}

const claveDe = (p: { zapatoId: string; colorId: string; talla: number }) =>
  `${p.zapatoId}|${p.colorId}|${Number(p.talla).toFixed(1)}`;

/**
 * Junta las líneas que piden el mismo (zapato, color, talla) y las ordena siempre igual.
 * El orden fijo es lo que evita interbloqueos cuando dos ventas bloquean varias filas a la vez.
 */
export function agruparPedidos(items: ItemStock[]): Pedido[] {
  const mapa = new Map<string, Pedido>();
  for (const i of items) {
    if (!i.zapatoId || !i.colorId || i.talla == null || !(i.cantidad > 0)) {
      continue;
    }
    const p = {
      zapatoId: i.zapatoId,
      colorId: i.colorId,
      talla: Number(i.talla),
      cantidad: i.cantidad,
    };
    const k = claveDe(p);
    const previo = mapa.get(k);
    if (previo) previo.cantidad += p.cantidad;
    else mapa.set(k, p);
  }
  return [...mapa.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([, p]) => p);
}

/** Texto para el vendedor: qué se pidió y cuánto queda. */
export function describirFaltante(f: Faltante): string {
  const que = [f.nombre ?? 'Producto', f.color ? `(${f.color})` : '']
    .filter(Boolean)
    .join(' ');
  const quedan =
    f.disponibles <= 0
      ? 'ya no hay'
      : `solo ${f.disponibles === 1 ? 'queda 1' : `quedan ${f.disponibles}`}`;
  return `${que} talla ${Number(f.talla)}: pides ${f.cantidad}, ${quedan}.`;
}

/**
 * Reserva stock dentro de una transacción: bloquea las filas de inventario (FOR UPDATE),
 * comprueba que alcance y descuenta. Si dos vendedores piden el último par al mismo tiempo,
 * el segundo espera, ve que ya no hay y recibe un 409; nunca se vende dos veces el mismo par.
 *
 * Un producto sin ninguna fila de inventario no se controla (aún no se lleva su stock).
 * Debe llamarse con el EntityManager de la transacción de la venta o del apartado.
 */
export async function reservarStock(
  em: EntityManager,
  items: ItemStock[],
): Promise<void> {
  const pedidos = agruparPedidos(items);
  const faltantes: Faltante[] = [];
  const aDescontar: { inv: Inventario; cantidad: number }[] = [];

  for (const p of pedidos) {
    const inv = await em.findOne(Inventario, {
      where: { zapatoId: p.zapatoId, colorId: p.colorId, talla: p.talla },
      lock: { mode: 'pessimistic_write' },
    });
    if (!inv) {
      const llevaStock =
        (await em.count(Inventario, { where: { zapatoId: p.zapatoId } })) > 0;
      if (llevaStock) faltantes.push({ ...p, disponibles: 0 });
      continue;
    }
    if (inv.cantidad < p.cantidad) {
      faltantes.push({ ...p, disponibles: inv.cantidad });
    } else {
      aDescontar.push({ inv, cantidad: p.cantidad });
    }
  }

  if (faltantes.length > 0) {
    throw await conflicto(em, faltantes);
  }

  for (const { inv, cantidad } of aDescontar) {
    inv.cantidad -= cantidad;
    await em.save(inv);
  }
}

async function conflicto(
  em: EntityManager,
  faltantes: Faltante[],
): Promise<ConflictException> {
  for (const f of faltantes) {
    f.nombre = (
      await em.findOne(Zapato, { where: { id: f.zapatoId } })
    )?.nombre;
    f.color = (await em.findOne(Color, { where: { id: f.colorId } }))?.nombre;
  }
  return new ConflictException({
    statusCode: 409,
    error: 'Conflict',
    message: [
      'Ya no hay stock suficiente:',
      ...faltantes.map(describirFaltante),
    ],
    faltantes,
  });
}
