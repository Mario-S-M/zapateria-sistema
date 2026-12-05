import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { And, LessThan, MoreThanOrEqual, Repository } from 'typeorm';
import { Abono } from '../entities/abono.entity';
import { Movimiento } from '../entities/movimiento.entity';
import { Venta } from '../entities/venta.entity';
import { MovimientosService } from '../movimientos/movimientos.service';
import { CorreoService } from './correo.service';
import { Resumen, resumenHtml } from './plantillas';
import { delicados, momentoMexico, rangoDelDia } from './resumen';

const CADA_MS = 5 * 60 * 1000;

/** Correo diario al cierre (RESUMEN_HORA, 21 h de México). RESUMEN_DIARIO=false lo apaga. */
@Injectable()
export class ResumenService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ResumenService.name);
  private reloj?: NodeJS.Timeout;
  private enviando = false;

  constructor(
    @InjectRepository(Venta) private ventas: Repository<Venta>,
    @InjectRepository(Abono) private abonos: Repository<Abono>,
    @InjectRepository(Movimiento) private historial: Repository<Movimiento>,
    private readonly movimientos: MovimientosService,
    private readonly correo: CorreoService,
  ) {}

  onModuleInit() {
    this.reloj = setInterval(() => void this.revisar(), CADA_MS);
    this.reloj.unref();
  }

  onModuleDestroy() {
    clearInterval(this.reloj);
  }

  /** Envía el de hoy si ya es hora y no se ha enviado (sobrevive reinicios). */
  async revisar(ahora = new Date()): Promise<void> {
    if (this.enviando || !this.correo.configurado()) return;
    if (process.env.RESUMEN_DIARIO === 'false') return;
    const { fecha, hora } = momentoMexico(ahora);
    if (hora < Number(process.env.RESUMEN_HORA || 21)) return;
    this.enviando = true;
    try {
      const ya = await this.historial.count({
        where: { accion: 'resumen diario', recursoId: fecha, ok: true },
      });
      if (!ya) await this.enviar(fecha);
    } catch (e) {
      this.logger.error(`Resumen diario: ${(e as Error).message}`);
    } finally {
      this.enviando = false;
    }
  }

  async enviar(fecha = momentoMexico(new Date()).fecha) {
    const resumen = await this.calcular(fecha);
    await this.correo.alDueno(`Resumen del ${fecha}`, resumenHtml(resumen));
    await this.movimientos.registrar({
      dispositivoId: null,
      dispositivoNombre: 'sistema',
      accion: 'resumen diario',
      recurso: 'correo',
      recursoId: fecha,
      resumen: `resumen diario enviado (${fecha})`,
      antes: null,
      despues: { ventas: resumen.ventas, total: resumen.total },
      datos: null,
      ok: true,
      codigo: 200,
      ip: null,
    });
    return { ok: true, fecha };
  }

  async calcular(fecha: string): Promise<Resumen> {
    const [desde, hasta] = rangoDelDia(fecha);
    const delDia = And(MoreThanOrEqual(desde), LessThan(hasta));
    const [ventas, abonos, movimientos] = await Promise.all([
      this.ventas.find({ where: { fecha: delDia } }),
      this.abonos.find({ where: { fecha: delDia } }),
      this.historial.find({
        where: { fecha: delDia },
        order: { fecha: 'ASC' },
      }),
    ]);
    return {
      fecha,
      ventas: ventas.length,
      total: ventas.reduce((s, v) => s + Number(v.total), 0),
      tarjeta: ventas.reduce((s, v) => s + Number(v.montoTarjeta), 0),
      abonos: abonos.reduce((s, a) => s + Number(a.monto), 0),
      delicados: delicados(movimientos),
      accesosFallidos: movimientos.filter(
        (m) => !m.ok && m.accion === 'iniciar sesión',
      ).length,
    };
  }
}
