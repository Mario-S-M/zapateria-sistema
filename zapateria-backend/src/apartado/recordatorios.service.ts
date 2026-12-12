import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Apartado, EstadoApartado } from '../entities/apartado.entity';
import type { Cupon } from '../entities/cupon.entity';
import { ConversacionWa } from '../entities/conversacion-wa.entity';
import { CuponNotificador } from '../cupones/cupon-notificador.service';
import { CuponesService } from '../cupones/cupones.service';
import { credencialesWa } from '../whatsapp/credenciales';
import { enviarContenido } from '../whatsapp/enviar';
import {
  DEFINICIONES,
  Plantillas,
  PLANTILLA_AVISO_HOY,
  PLANTILLA_AVISO_SEMANA,
} from '../whatsapp/plantillas';
import { ApartadoService } from './apartado.service';
import {
  diasRestantes,
  enHorarioDeAvisos,
  Etapa,
  etapaPendiente,
  fechaLarga,
  montoParaExtender,
  whatsappDeTelefonoMx,
  yaVencio,
} from './reglas';

const CADA_MS = 60 * 60 * 1000;
/** Un cupón recién emitido lo manda quien lo emitió; el job solo rescata los que se quedaron. */
const GRACIA_CUPON_MS = 2 * 60 * 1000;
const MAX_LISTA = 900;

const pesos = (n: number) => `$${n.toFixed(2)}`;
const redondear = (n: number) => Math.round(n * 100) / 100;

const FECHA_HORA = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/Mexico_City',
  day: '2-digit',
  month: '2-digit',
  year: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** «12/12/26 13:06» en hora de Morelia. */
export const fechaHoraLocal = (f: Date): string =>
  FECHA_HORA.format(new Date(f)).replace(', ', ' ');

/** Abonos en UNA línea (las variables de plantilla no admiten saltos): «1) 12/12/26 13:06 $50.00 · 2) …». */
export function listaDeAbonos(
  abonos: { monto: number; fecha: Date }[],
): string {
  const linea = [...abonos]
    .sort((a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime())
    .map((x, i) => `${i + 1}) ${fechaHoraLocal(x.fecha)} ${pesos(x.monto)}`)
    .join(' · ');
  return linea.length > MAX_LISTA ? `${linea.slice(0, MAX_LISTA - 1)}…` : linea;
}

/**
 * Variables de las plantillas de aviso: 1 nombre, 2 folio, 3 vencimiento, 4 total abonado,
 * 5 abonos en una línea, 6 saldo, 7 cuánto abonar para extender (o que ya no puede extenderse).
 */
export function variablesAviso(a: Apartado): Record<string, string> {
  const abonos = a.abonos ?? [];
  const abonado = redondear(abonos.reduce((s, x) => s + x.monto, 0));
  const saldo = redondear(a.total - abonado);
  const extender = a.extendido
    ? 'Este apartado ya se extendió una vez y ya no puede extenderse otra vez.'
    : `Si abonas ${pesos(montoParaExtender(saldo))} o más, se extiende 1 semana (solo se puede una vez).`;
  return {
    '1': (a.clienteNombre.trim().split(/\s+/)[0] || 'cliente').slice(0, 40),
    '2': a.folio,
    '3': fechaLarga(a.vence as Date),
    '4': abonado.toFixed(2),
    '5': listaDeAbonos(abonos) || 'sin abonos',
    '6': saldo.toFixed(2),
    '7': extender,
  };
}

const PLANTILLA_DE: Record<Etapa, string> = {
  d7: PLANTILLA_AVISO_SEMANA,
  hoy: PLANTILLA_AVISO_HOY,
};

/**
 * Avisa por WhatsApp a quien tiene un apartado (1 semana antes y el día que vence), cancela solo
 * los apartados vencidos (el calzado vuelve a existencias y lo abonado pasa a un cupón) y manda
 * los cupones que quedaron sin avisar. Todo va con plantillas aprobadas por Meta. Se enciende con
 * RECORDATORIOS_APARTADO=true.
 */
@Injectable()
export class RecordatoriosService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RecordatoriosService.name);
  private readonly plantillas = new Plantillas();
  private reloj: NodeJS.Timeout | null = null;
  private ocupado = false;

  constructor(
    @InjectRepository(Apartado)
    private readonly apartados: Repository<Apartado>,
    @InjectRepository(ConversacionWa)
    private readonly conversaciones: Repository<ConversacionWa>,
    private readonly apartadoService: ApartadoService,
    private readonly cupones: CuponesService,
    private readonly notificador: CuponNotificador,
  ) {}

  async onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    // Apartados anteriores a los avisos: un mes de calendario desde su fecha.
    await this.apartados
      .query(
        `UPDATE apartados SET vence = fecha + interval '1 month' WHERE vence IS NULL AND estado = 'ACTIVO'`,
      )
      .catch((e: Error) =>
        this.logger.warn(`No se pudo rellenar «vence»: ${e.message}`),
      );
    this.reloj = setInterval(() => {
      this.revisar().catch((e: Error) =>
        this.logger.warn(`Revisión de avisos falló: ${e.message}`),
      );
    }, CADA_MS);
  }

  onModuleDestroy() {
    if (this.reloj) clearInterval(this.reloj);
  }

  /** Estado ante Meta de las 4 plantillas. */
  async estadoPlantillas() {
    const cred = await credencialesWa(this.conversaciones);
    if (!cred)
      throw new ServiceUnavailableException('WhatsApp no está configurado');
    const estados: {
      nombre: string;
      sid: string | null;
      estado: string;
      motivo?: string;
    }[] = [];
    for (const def of DEFINICIONES) {
      const sid = await this.plantillas.buscar(
        def.nombre,
        cred.accountSid,
        cred.token,
      );
      if (!sid) {
        estados.push({ nombre: def.nombre, sid: null, estado: 'no creada' });
        continue;
      }
      const e = await this.plantillas.estadoAprobacion(
        sid,
        cred.accountSid,
        cred.token,
      );
      estados.push({ nombre: def.nombre, sid, ...e });
    }
    return estados;
  }

  /** Crea las 4 plantillas y las manda a revisión de Meta (las ya enviadas no se repiten). */
  async enviarPlantillasAAprobacion() {
    const cred = await credencialesWa(this.conversaciones);
    if (!cred)
      throw new ServiceUnavailableException('WhatsApp no está configurado');
    for (const def of DEFINICIONES) {
      const sid = await this.plantillas.asegurar(
        def,
        cred.accountSid,
        cred.token,
      );
      const actual = await this.plantillas.estadoAprobacion(
        sid,
        cred.accountSid,
        cred.token,
      );
      if (actual.estado === 'unsubmitted') {
        await this.plantillas.enviarAAprobacion(
          sid,
          def.nombre,
          cred.accountSid,
          cred.token,
        );
      }
    }
    return this.estadoPlantillas();
  }

  /**
   * Cada hora: cancela los apartados vencidos (a cualquier hora, para que el calzado vuelva a
   * existencias) y, dentro de la ventana de avisos, manda los avisos de la etapa que toque y los
   * cupones pendientes. Devuelve cuántos mensajes salieron.
   */
  async revisar(ahora = new Date()): Promise<number> {
    if (process.env.RECORDATORIOS_APARTADO !== 'true') return 0;
    if (this.ocupado) return 0;
    this.ocupado = true;
    try {
      const enVentana = enHorarioDeAvisos(ahora);
      let enviados = 0;
      const activos = await this.apartados.find({
        where: { estado: EstadoApartado.ACTIVO },
        relations: ['abonos'],
      });
      for (const a of activos) {
        if (!a.vence) continue;
        try {
          if (yaVencio(a.vence, ahora)) {
            if (await this.cancelarVencido(a, enVentana)) enviados++;
            continue;
          }
          if (!enVentana) continue;
          const etapa = etapaPendiente(
            diasRestantes(a.vence, ahora),
            a.recordatorios ?? {},
            !!a.extendido,
          );
          if (etapa && (await this.mandar(a, etapa, ahora))) enviados++;
        } catch (e) {
          // Sin reintentos en bucle: se prueba de nuevo en la próxima hora.
          this.logger.warn(
            `Apartado ${a.folio} no se procesó: ${(e as Error).message}`,
          );
        }
      }
      if (enVentana) enviados += await this.enviarCuponesPendientes(ahora);
      return enviados;
    } finally {
      this.ocupado = false;
    }
  }

  /**
   * Cancela un apartado vencido (regresa el calzado) y deja lo abonado en un cupón. Fuera de la
   * ventana el cupón se emite pero no se avisa: el job lo manda al entrar a la ventana.
   */
  private async cancelarVencido(
    a: Apartado,
    enVentana: boolean,
  ): Promise<boolean> {
    // Una sola transacción: calzado de vuelta + apartado cancelado + cupón. Si algo falla, no se
    // cancela nada y se reintenta en la siguiente pasada.
    const { cupon } = await this.apartadoService.cancelarPorVencimiento(a.id);
    this.logger.log(
      `Apartado ${a.folio} vencido: cancelado y calzado devuelto`,
    );
    if (!cupon) return false;
    if (!enVentana) return false;
    return this.notificador.enviarCupon(cupon, 'apartado_vencido');
  }

  /** Cupones activos que aún no se avisan (emitidos fuera de ventana o cuyo envío falló). */
  private async enviarCuponesPendientes(ahora: Date): Promise<number> {
    let enviados = 0;
    let pendientes: Cupon[];
    try {
      pendientes = await this.cupones.pendientesDeAviso();
    } catch (e) {
      this.logger.warn(
        `No se pudieron leer los cupones pendientes: ${(e as Error).message}`,
      );
      return 0;
    }
    for (const c of pendientes) {
      if (ahora.getTime() - new Date(c.createdAt).getTime() < GRACIA_CUPON_MS)
        continue;
      try {
        const motivo = c.cuponOrigenId ? 'saldo_restante' : 'apartado_vencido';
        // El notificador deja el cupón marcado como notificado cuando el envío sale.
        if (await this.notificador.enviarCupon(c, motivo)) enviados++;
      } catch (e) {
        this.logger.warn(`Cupón ${c.codigo} no salió: ${(e as Error).message}`);
      }
    }
    return enviados;
  }

  /** Para probar: manda ya el aviso de una etapa de un apartado, sin esperar su fecha. */
  async probar(id: string, etapa: Etapa): Promise<{ enviado: boolean }> {
    const a = await this.apartados.findOne({
      where: { id },
      relations: ['abonos'],
    });
    if (!a) throw new NotFoundException('Apartado no encontrado');
    if (a.estado !== EstadoApartado.ACTIVO || !a.vence) {
      throw new BadRequestException('El apartado no está activo');
    }
    return { enviado: await this.mandar(a, etapa, new Date(), true) };
  }

  /** Manda el aviso; solo si salió lo marca como enviado. Lanza si no se pudo mandar. */
  private async mandar(
    a: Apartado,
    etapa: Etapa,
    ahora: Date,
    prueba = false,
  ): Promise<boolean> {
    const para = whatsappDeTelefonoMx(a.clienteTelefono);
    const abonado = (a.abonos ?? []).reduce((s, x) => s + x.monto, 0);
    const saldo = redondear(a.total - abonado);
    if (!para || saldo <= 0 || !a.vence) return false;

    const cred = await credencialesWa(this.conversaciones);
    if (!cred) return false;
    const sid = await this.plantillas.sidAprobada(
      PLANTILLA_DE[etapa],
      cred.accountSid,
      cred.token,
    );
    await enviarContenido({
      ...cred,
      para,
      contentSid: sid,
      variables: variablesAviso(a),
    });
    if (!prueba) {
      await this.apartados.update(a.id, {
        recordatorios: {
          ...(a.recordatorios ?? {}),
          [etapa]: ahora.toISOString(),
        },
      });
    }
    this.logger.log(`Aviso «${etapa}» enviado del apartado ${a.folio}`);
    return true;
  }
}
