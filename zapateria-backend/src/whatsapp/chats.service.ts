import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Subject } from 'rxjs';
import { LessThan, Repository } from 'typeorm';
import { ConversacionWa, ModoChat } from '../entities/conversacion-wa.entity';
import { AutorMensaje, MensajeWa } from '../entities/mensaje-wa.entity';
import { enviarWhatsapp, MensajeSaliente } from './enviar';

const HORA_MS = 3600000;
/** WhatsApp solo deja contestar con texto libre durante las 24 h siguientes al último mensaje del cliente. */
export const VENTANA_MS = 24 * HORA_MS;
const MAX_TEXTO = 1000;

export interface VistaConversacion {
  id: string;
  /** «+52…» */
  telefono: string;
  nombre: string | null;
  modo: ModoChat;
  operador: string | null;
  noLeidos: number;
  ultimoTexto: string | null;
  ultimoMensajeEn: Date | null;
  /** false cuando ya pasaron las 24 h y WhatsApp no deja contestar con texto libre. */
  puedeResponder: boolean;
}

export interface VistaMensaje {
  id: string;
  conversacionId: string;
  autor: AutorMensaje;
  operador: string | null;
  texto: string;
  createdAt: Date;
}

export type EventoChat =
  | {
      tipo: 'mensaje';
      conversacion: VistaConversacion;
      mensaje: VistaMensaje;
    }
  | { tipo: 'conversacion'; conversacion: VistaConversacion }
  | { tipo: 'bot'; conversacionId: string; escribiendo: boolean };

/** Nombre de la persona de la sesión: los equipos se llaman «Nombre · dispositivo». */
export function nombreOperador(sesion?: { nombre?: string } | null): string {
  const nombre = (sesion?.nombre ?? '').split(' · ')[0].trim();
  return nombre || 'Operador';
}

export interface EntranteWa {
  telefono: string;
  nombre?: string | null;
  miNumero?: string | null;
  accountSid?: string | null;
  texto: string;
  sid?: string | null;
}

@Injectable()
export class ChatsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ChatsService.name);
  private limpieza?: NodeJS.Timeout;
  /** Todo lo que pasa en los chats; la pantalla en vivo lo recibe por WebSocket. */
  readonly eventos = new Subject<EventoChat>();

  /** Se puede cambiar en pruebas. */
  enviar: (m: MensajeSaliente) => Promise<string> = enviarWhatsapp;

  constructor(
    @InjectRepository(ConversacionWa)
    private readonly conversaciones: Repository<ConversacionWa>,
    @InjectRepository(MensajeWa)
    private readonly mensajes: Repository<MensajeWa>,
  ) {}

  onModuleInit() {
    void this.limpiar();
    this.limpieza = setInterval(() => void this.limpiar(), 6 * HORA_MS);
    this.limpieza.unref();
  }

  onModuleDestroy() {
    if (this.limpieza) clearInterval(this.limpieza);
  }

  /** Días que se conservan los mensajes (WHATSAPP_RETENCION_DIAS, 30 por defecto). */
  private get retencionMs() {
    const dias = Number(process.env.WHATSAPP_RETENCION_DIAS ?? 30);
    return (dias > 0 ? dias : 30) * 24 * HORA_MS;
  }

  /** Horas sin que el operador escriba para que el bot retome la conversación. */
  private get operadorMs() {
    const horas = Number(process.env.WHATSAPP_OPERADOR_HORAS ?? 4);
    return (horas > 0 ? horas : 4) * HORA_MS;
  }

  /** Borra los mensajes y chats más viejos que la retención. */
  async limpiar(ahora = Date.now()): Promise<void> {
    try {
      const limite = new Date(ahora - this.retencionMs);
      await this.mensajes.delete({ createdAt: LessThan(limite) });
      await this.conversaciones.delete({ ultimoMensajeEn: LessThan(limite) });
    } catch (e) {
      this.logger.warn(
        `No se pudo limpiar chats viejos: ${(e as Error).message}`,
      );
    }
  }

  vista(c: ConversacionWa, ahora = Date.now()): VistaConversacion {
    return {
      id: c.id,
      telefono: c.telefono.replace(/^whatsapp:/, ''),
      nombre: c.nombre,
      modo: c.modo,
      operador: c.operador,
      noLeidos: c.noLeidos,
      ultimoTexto: c.ultimoTexto,
      ultimoMensajeEn: c.ultimoMensajeEn,
      puedeResponder:
        !!c.ultimoEntranteEn &&
        ahora - c.ultimoEntranteEn.getTime() < VENTANA_MS,
    };
  }

  private vistaMensaje(m: MensajeWa): VistaMensaje {
    return {
      id: m.id,
      conversacionId: m.conversacionId,
      autor: m.autor,
      operador: m.operador,
      texto: m.texto,
      createdAt: m.createdAt,
    };
  }

  /** Guarda el mensaje del cliente y avisa en vivo. Si un operador lleva horas callado, el bot retoma. */
  async registrarEntrante(d: EntranteWa): Promise<ConversacionWa> {
    const ahora = new Date();
    let c = await this.conversaciones.findOne({
      where: { telefono: d.telefono },
    });
    if (!c) {
      c = this.conversaciones.create({
        telefono: d.telefono,
        modo: 'bot',
        operador: null,
        operadorActivoEn: null,
        noLeidos: 0,
      });
    }
    if (d.nombre) c.nombre = d.nombre;
    if (d.miNumero) c.miNumero = d.miNumero;
    if (d.accountSid) c.accountSid = d.accountSid;
    if (
      c.modo === 'operador' &&
      c.operadorActivoEn &&
      ahora.getTime() - c.operadorActivoEn.getTime() > this.operadorMs
    ) {
      c.modo = 'bot';
      c.operador = null;
    }
    c.noLeidos += 1;
    c.ultimoEntranteEn = ahora;
    c.ultimoMensajeEn = ahora;
    c.ultimoTexto = d.texto.slice(0, 200);
    c = await this.conversaciones.save(c);
    const m = await this.mensajes.save(
      this.mensajes.create({
        conversacionId: c.id,
        autor: 'cliente',
        operador: null,
        texto: d.texto,
        sid: d.sid ?? null,
      }),
    );
    this.eventos.next({
      tipo: 'mensaje',
      conversacion: this.vista(c),
      mensaje: this.vistaMensaje(m),
    });
    return c;
  }

  /** Guarda lo que contestó el bot. */
  async registrarBot(conversacionId: string, texto: string): Promise<void> {
    const c = await this.conversaciones.findOne({
      where: { id: conversacionId },
    });
    if (!c) return;
    const m = await this.mensajes.save(
      this.mensajes.create({
        conversacionId,
        autor: 'bot',
        operador: null,
        texto,
        sid: null,
      }),
    );
    c.ultimoMensajeEn = m.createdAt;
    c.ultimoTexto = texto.slice(0, 200);
    c.noLeidos = 0;
    await this.conversaciones.save(c);
    this.eventos.next({
      tipo: 'mensaje',
      conversacion: this.vista(c),
      mensaje: this.vistaMensaje(m),
    });
  }

  /** «El bot está escribiendo…» en la pantalla de los operadores. */
  botEscribiendo(conversacionId: string, escribiendo: boolean): void {
    this.eventos.next({ tipo: 'bot', conversacionId, escribiendo });
  }

  async modoDe(conversacionId: string): Promise<ModoChat> {
    const c = await this.conversaciones.findOne({
      where: { id: conversacionId },
    });
    return c?.modo ?? 'bot';
  }

  async listar(): Promise<VistaConversacion[]> {
    const todas = await this.conversaciones.find({
      order: { ultimoMensajeEn: 'DESC' },
      take: 200,
    });
    const ahora = Date.now();
    return todas.map((c) => this.vista(c, ahora));
  }

  async mensajesDe(
    id: string,
    antes?: Date,
    limite = 60,
  ): Promise<VistaMensaje[]> {
    await this.obtener(id);
    const filas = await this.mensajes.find({
      where: antes
        ? { conversacionId: id, createdAt: LessThan(antes) }
        : { conversacionId: id },
      order: { createdAt: 'DESC' },
      take: Math.min(Math.max(limite, 1), 200),
    });
    return filas.reverse().map((m) => this.vistaMensaje(m));
  }

  private async obtener(id: string): Promise<ConversacionWa> {
    const c = await this.conversaciones.findOne({ where: { id } });
    if (!c) throw new NotFoundException('Conversación no encontrada');
    return c;
  }

  private async guardarYAvisar(c: ConversacionWa): Promise<VistaConversacion> {
    const guardada = await this.conversaciones.save(c);
    const v = this.vista(guardada);
    this.eventos.next({ tipo: 'conversacion', conversacion: v });
    return v;
  }

  /** El operador toma el chat: el bot deja de contestar. */
  async tomar(id: string, operador: string): Promise<VistaConversacion> {
    const c = await this.obtener(id);
    c.modo = 'operador';
    c.operador = operador;
    c.operadorActivoEn = new Date();
    return this.guardarYAvisar(c);
  }

  /** Se devuelve el chat al bot. */
  async devolver(id: string): Promise<VistaConversacion> {
    const c = await this.obtener(id);
    c.modo = 'bot';
    c.operador = null;
    c.operadorActivoEn = null;
    return this.guardarYAvisar(c);
  }

  async marcarLeido(id: string): Promise<VistaConversacion> {
    const c = await this.obtener(id);
    c.noLeidos = 0;
    return this.guardarYAvisar(c);
  }

  /** El operador contesta desde la app: se manda por Twilio y el chat queda a su nombre. */
  async enviarComoOperador(
    id: string,
    texto: string,
    operador: string,
  ): Promise<VistaMensaje> {
    const limpio = texto.trim();
    if (!limpio || limpio.length > MAX_TEXTO) {
      throw new ConflictException(
        `El mensaje debe tener de 1 a ${MAX_TEXTO} caracteres`,
      );
    }
    const c = await this.obtener(id);
    if (
      !c.ultimoEntranteEn ||
      Date.now() - c.ultimoEntranteEn.getTime() >= VENTANA_MS
    ) {
      throw new ConflictException(
        'Pasaron más de 24 horas desde el último mensaje del cliente: WhatsApp solo permite plantillas aprobadas.',
      );
    }
    const token = process.env.TWILIO_AUTH_TOKEN;
    if (!token)
      throw new ServiceUnavailableException('WhatsApp no está configurado');
    if (!c.accountSid || !c.miNumero) {
      throw new ConflictException(
        'Falta que el cliente escriba una vez más para poder contestarle',
      );
    }
    let sid: string;
    try {
      sid = await this.enviar({
        accountSid: c.accountSid,
        token,
        desde: c.miNumero,
        para: c.telefono,
        texto: limpio,
      });
    } catch (e) {
      this.logger.warn(
        `No se pudo enviar el mensaje del operador: ${(e as Error).message}`,
      );
      throw new ServiceUnavailableException(
        'No se pudo enviar el mensaje por WhatsApp',
      );
    }
    const m = await this.mensajes.save(
      this.mensajes.create({
        conversacionId: id,
        autor: 'operador',
        operador,
        texto: limpio,
        sid: sid || null,
      }),
    );
    c.modo = 'operador';
    c.operador = operador;
    c.operadorActivoEn = new Date();
    c.ultimoMensajeEn = m.createdAt;
    c.ultimoTexto = limpio.slice(0, 200);
    c.noLeidos = 0;
    const guardada = await this.conversaciones.save(c);
    this.eventos.next({
      tipo: 'mensaje',
      conversacion: this.vista(guardada),
      mensaje: this.vistaMensaje(m),
    });
    return this.vistaMensaje(m);
  }
}
