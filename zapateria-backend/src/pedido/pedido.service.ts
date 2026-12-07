import { randomInt } from 'node:crypto';
import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, LessThan } from 'typeorm';
import { Inventario } from '../entities/inventario.entity';
import {
  EstadoPedido,
  Pedido,
  TipoEntrega,
  ZonaEntrega,
} from '../entities/pedido.entity';
import { PedidoItem } from '../entities/pedido-item.entity';
import { reservarStock } from '../inventario/stock.helper';

export interface NuevoPedido {
  clienteNombre: string;
  clienteTelefono: string | null;
  tipoEntrega: TipoEntrega;
  zona?: ZonaEntrega | null;
  calle?: string | null;
  colonia?: string | null;
  codigoPostal?: string | null;
  costoEnvio?: number;
  items: {
    zapatoId: string;
    colorId: string;
    nombre: string;
    color: string | null;
    talla: number;
    cantidad: number;
    precioUnitario: number;
  }[];
}

/** Minutos que se aparta el stock de un pedido sin pagar (PEDIDOS_RESERVA_MIN, 24 h por omisión). */
export const minutosDeReserva = () =>
  Math.max(5, Number(process.env.PEDIDOS_RESERVA_MIN ?? 1440));

const ALFABETO = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/** Folio corto y fácil de dictar: PED-7K3M9Q. */
export function folioDePedido(): string {
  let s = '';
  for (let i = 0; i < 6; i++) s += ALFABETO[randomInt(ALFABETO.length)];
  return `PED-${s}`;
}

@Injectable()
export class PedidoService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PedidoService.name);
  private reloj: NodeJS.Timeout | null = null;

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** Cada 5 minutos libera los pedidos que no se pagaron a tiempo. */
  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    this.reloj = setInterval(
      () => {
        this.expirarVencidos().catch((e: Error) =>
          this.logger.warn(`No se pudieron expirar pedidos: ${e.message}`),
        );
      },
      5 * 60 * 1000,
    );
    this.reloj.unref();
  }

  onModuleDestroy() {
    if (this.reloj) clearInterval(this.reloj);
  }

  /**
   * Crea el pedido y aparta el stock en una sola transacción. Si ya no alcanza algún par,
   * lanza 409 (con `faltantes`) y no guarda nada.
   */
  async crear(datos: NuevoPedido): Promise<Pedido> {
    const items = datos.items.map((i) => ({
      ...i,
      subtotal: Math.round(i.precioUnitario * i.cantidad * 100) / 100,
    }));
    const envio = datos.costoEnvio ?? 0;
    const total = items.reduce((s, i) => s + i.subtotal, 0) + envio;
    return this.dataSource.transaction(async (em) => {
      await reservarStock(em, items);
      const pedido = em.create(Pedido, {
        folio: folioDePedido(),
        clienteNombre: datos.clienteNombre,
        clienteTelefono: datos.clienteTelefono,
        tipoEntrega: datos.tipoEntrega,
        zona: datos.zona ?? null,
        calle: datos.calle ?? null,
        colonia: datos.colonia ?? null,
        codigoPostal: datos.codigoPostal ?? null,
        estado: EstadoPedido.PENDIENTE_PAGO,
        total,
        costoEnvio: envio,
        expiraEn: new Date(Date.now() + minutosDeReserva() * 60000),
      });
      const guardado = await em.save(pedido);
      await em.save(
        items.map((i) =>
          em.create(PedidoItem, {
            pedidoId: guardado.id,
            zapatoId: i.zapatoId,
            colorId: i.colorId,
            nombre: i.nombre,
            color: i.color,
            talla: i.talla,
            cantidad: i.cantidad,
            precioUnitario: i.precioUnitario,
            subtotal: i.subtotal,
          }),
        ),
      );
      guardado.items = await em.find(PedidoItem, {
        where: { pedidoId: guardado.id },
      });
      return guardado;
    });
  }

  /** Devuelve al inventario lo apartado por un pedido y lo marca cancelado o expirado. */
  async liberar(
    id: string,
    estado: EstadoPedido.CANCELADO | EstadoPedido.EXPIRADO,
  ): Promise<boolean> {
    return this.dataSource.transaction(async (em) => {
      const pedido = await em.findOne(Pedido, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!pedido || pedido.estado !== EstadoPedido.PENDIENTE_PAGO) {
        return false;
      }
      const items = await em.find(PedidoItem, { where: { pedidoId: id } });
      for (const i of items) await this.devolver(em, i);
      await em.update(Pedido, id, { estado });
      return true;
    });
  }

  /** Libera todos los pedidos sin pagar cuyo tiempo de apartado ya pasó. */
  async expirarVencidos(ahora = new Date()): Promise<number> {
    const vencidos = await this.dataSource.getRepository(Pedido).find({
      where: { estado: EstadoPedido.PENDIENTE_PAGO, expiraEn: LessThan(ahora) },
      select: { id: true },
    });
    let n = 0;
    for (const v of vencidos) {
      if (await this.liberar(v.id, EstadoPedido.EXPIRADO)) n++;
    }
    return n;
  }

  private async devolver(em: EntityManager, i: PedidoItem) {
    if (!i.zapatoId || !i.colorId) return;
    const inv = await em.findOne(Inventario, {
      where: { zapatoId: i.zapatoId, colorId: i.colorId, talla: i.talla },
      lock: { mode: 'pessimistic_write' },
    });
    if (inv) {
      inv.cantidad += i.cantidad;
      await em.save(inv);
    }
  }
}
