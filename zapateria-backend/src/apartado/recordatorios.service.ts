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
import { IsNull, Not, Repository } from 'typeorm';
import { Apartado, EstadoApartado } from '../entities/apartado.entity';
import { ConversacionWa } from '../entities/conversacion-wa.entity';
import { enviarContenido } from '../whatsapp/enviar';
import { Plantillas, PLANTILLA_RECORDATORIO } from '../whatsapp/plantillas';
import {
  diasRestantes,
  enHorarioDeAvisos,
  Etapa,
  etapaPendiente,
  fechaLarga,
  whatsappDeTelefonoMx,
} from './reglas';

const CADA_MS = 60 * 60 * 1000;

interface Credenciales {
  accountSid: string;
  token: string;
  desde: string;
}

/**
 * Avisa por WhatsApp a quien tiene un apartado: 15 días antes, 1 semana antes y el día que
 * vence. Va con una plantilla aprobada por Meta (el cliente no ha escrito en 24 h). Se enciende
 * con RECORDATORIOS_APARTADO=true.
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
  ) {}

  async onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    // Apartados anteriores a los avisos: 30 días desde su fecha. Sin avisos de etapas ya pasadas.
    await this.apartados
      .query(
        `UPDATE apartados SET vence = fecha + interval '30 days' WHERE vence IS NULL AND estado = 'ACTIVO'`,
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

  private async credenciales(): Promise<Credenciales | null> {
    const token = process.env.TWILIO_AUTH_TOKEN;
    if (!token) return null;
    let accountSid = process.env.TWILIO_ACCOUNT_SID;
    let desde = process.env.TWILIO_WHATSAPP_FROM;
    if (!accountSid || !desde) {
      // La cuenta y el número salen del último chat: Twilio los manda en cada mensaje.
      const c = await this.conversaciones.findOne({
        where: { accountSid: Not(IsNull()), miNumero: Not(IsNull()) },
        order: { ultimoEntranteEn: 'DESC' },
      });
      accountSid = accountSid ?? c?.accountSid ?? undefined;
      desde = desde ?? c?.miNumero ?? undefined;
    }
    return accountSid && desde ? { accountSid, token, desde } : null;
  }

  /** Estado de la plantilla ante Meta; solo se manda cuando está aprobada. */
  async estadoPlantilla() {
    const cred = await this.credenciales();
    if (!cred)
      throw new ServiceUnavailableException('WhatsApp no está configurado');
    const sid = await this.plantillas.buscar(
      PLANTILLA_RECORDATORIO,
      cred.accountSid,
      cred.token,
    );
    if (!sid)
      return { nombre: PLANTILLA_RECORDATORIO, sid: null, estado: 'no creada' };
    const e = await this.plantillas.estadoAprobacion(
      sid,
      cred.accountSid,
      cred.token,
    );
    return { nombre: PLANTILLA_RECORDATORIO, sid, ...e };
  }

  /** Crea la plantilla y la manda a revisión de Meta (una sola vez: si ya fue enviada, no repite). */
  async enviarPlantillaAAprobacion() {
    const cred = await this.credenciales();
    if (!cred)
      throw new ServiceUnavailableException('WhatsApp no está configurado');
    const sid = await this.plantillas.recordatorioApartado(
      cred.accountSid,
      cred.token,
    );
    const actual = await this.plantillas.estadoAprobacion(
      sid,
      cred.accountSid,
      cred.token,
    );
    if (actual.estado === 'unsubmitted') {
      await this.plantillas.enviarAAprobacion(sid, cred.accountSid, cred.token);
    }
    return this.estadoPlantilla();
  }

  /** Revisa todos los apartados activos y manda los avisos que toquen hoy. */
  async revisar(ahora = new Date()): Promise<number> {
    if (process.env.RECORDATORIOS_APARTADO !== 'true') return 0;
    if (!enHorarioDeAvisos(ahora) || this.ocupado) return 0;
    this.ocupado = true;
    try {
      const activos = await this.apartados.find({
        where: { estado: EstadoApartado.ACTIVO },
        relations: ['abonos'],
      });
      let enviados = 0;
      for (const a of activos) {
        if (!a.vence) continue;
        const etapa = etapaPendiente(
          diasRestantes(a.vence, ahora),
          a.recordatorios ?? {},
        );
        if (!etapa) continue;
        try {
          if (await this.mandar(a, etapa, ahora)) enviados++;
        } catch (e) {
          // Sin reintentos en bucle: la etapa sigue pendiente y se prueba en la próxima hora.
          this.logger.warn(
            `Aviso de ${a.folio} no salió: ${(e as Error).message}`,
          );
        }
      }
      return enviados;
    } finally {
      this.ocupado = false;
    }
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

  private async mandar(
    a: Apartado,
    etapa: Etapa,
    ahora: Date,
    prueba = false,
  ): Promise<boolean> {
    const para = whatsappDeTelefonoMx(a.clienteTelefono);
    const abonado = (a.abonos ?? []).reduce((s, x) => s + x.monto, 0);
    const saldo = Math.round((a.total - abonado) * 100) / 100;
    if (!para || saldo <= 0 || !a.vence) return false;

    const cred = await this.credenciales();
    if (!cred) return false;
    const sid = await this.plantillas.buscar(
      PLANTILLA_RECORDATORIO,
      cred.accountSid,
      cred.token,
    );
    if (!sid) throw new Error('La plantilla del recordatorio no está creada');
    const { estado } = await this.plantillas.estadoAprobacion(
      sid,
      cred.accountSid,
      cred.token,
    );
    if (estado !== 'approved') {
      throw new Error(`La plantilla aún no está aprobada por Meta (${estado})`);
    }

    await enviarContenido({
      ...cred,
      para,
      contentSid: sid,
      variables: {
        '1': (a.clienteNombre.trim().split(/\s+/)[0] || 'cliente').slice(0, 40),
        '2': a.folio,
        '3': fechaLarga(a.vence),
        '4': saldo.toFixed(2),
      },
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
