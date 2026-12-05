import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Intentos } from '../auth/intentos';
import { Apartado } from '../entities/apartado.entity';
import { Color } from '../entities/color.entity';
import { Venta } from '../entities/venta.entity';
import { Zapato } from '../entities/zapato.entity';
import { CorreoService } from './correo.service';
import { NEGOCIO, Ticket, ticketHtml } from './plantillas';

interface Linea {
  zapato?: Zapato | null;
  colorId?: string | null;
  talla?: number | null;
  cantidad: number;
  subtotal: number;
}

@Injectable()
export class TicketsService {
  constructor(
    @InjectRepository(Venta) private ventas: Repository<Venta>,
    @InjectRepository(Apartado) private apartados: Repository<Apartado>,
    @InjectRepository(Color) private colores: Repository<Color>,
    private readonly correo: CorreoService,
    private readonly intentos: Intentos,
  ) {}

  /** Manda al cliente el ticket de una venta o apartado, buscado por folio. */
  async enviar(folio: string, para: string, dispositivoId: string) {
    const llave = `ticket:${dispositivoId}`;
    this.intentos.revisar(llave, 30);
    this.intentos.fallo(llave);
    const ticket = await this.armar(folio);
    await this.correo.enviar(
      para,
      `Tu ticket ${ticket.folio} · ${NEGOCIO.nombre}`,
      ticketHtml(ticket),
    );
    return { ok: true, folio: ticket.folio };
  }

  private async armar(folio: string): Promise<Ticket> {
    const venta = await this.ventas.findOne({
      where: { folio },
      relations: ['items', 'items.zapato'],
    });
    if (venta) {
      return {
        tipo: 'venta',
        folio,
        fecha: venta.fecha,
        total: Number(venta.total),
        metodo: venta.metodoPago.toLowerCase(),
        lineas: await this.lineas(venta.items),
      };
    }
    const apartado = await this.apartados.findOne({
      where: { folio },
      relations: ['items', 'items.zapato', 'abonos'],
    });
    if (!apartado) throw new NotFoundException('No encontré ese folio');
    return {
      tipo: 'apartado',
      folio,
      fecha: apartado.fecha,
      cliente: apartado.clienteNombre,
      total: Number(apartado.total),
      abonos: apartado.abonos.reduce((s, a) => s + Number(a.monto), 0),
      lineas: await this.lineas(apartado.items),
    };
  }

  private async lineas(items: Linea[]) {
    const colores = new Map(
      (await this.colores.find()).map((c) => [c.id, c.nombre]),
    );
    return items.map((i) => ({
      nombre: i.zapato ? `${i.zapato.nombre} ${i.zapato.modelo}` : 'Artículo',
      detalle: [
        i.colorId ? colores.get(i.colorId) : null,
        i.talla ? `Talla ${Number(i.talla)}` : null,
      ]
        .filter(Boolean)
        .join(' · '),
      cantidad: i.cantidad,
      subtotal: Number(i.subtotal),
    }));
  }
}
