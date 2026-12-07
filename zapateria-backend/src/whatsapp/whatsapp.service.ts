import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Inventario } from '../entities/inventario.entity';
import { Zapato } from '../entities/zapato.entity';
import { armarFicha } from '../publicacion/ficha';
import { AgrupadorMensajes } from './agrupar';
import { conPresentacion, Conversaciones, tipoDeMensaje } from './presentacion';
import {
  AYUDA,
  buscarModelos,
  pasoConversacion,
  pideUbicacion,
  respuestaVarios,
  SIN_RESULTADO,
  UBICACION,
} from './consulta';
import { Contextos, paginaDe } from './contexto';
import { ClienteIa, OpenAiRedactor, respuestaConfiable } from './ia';

const MAX_TEXTO = 600;
/** Mensajes con IA por cliente y hora: tope para que nadie gaste el saldo. */
const MAX_IA_POR_HORA = 15;

/** Contesta por WhatsApp con las existencias y precios reales de la tienda. */
@Injectable()
export class WhatsappService {
  private readonly logger = new Logger(WhatsappService.name);
  private readonly usos = new Map<string, { n: number; desde: number }>();
  /** Se arma con OPENAI_API_KEY y WHATSAPP_IA=true; sin eso contesta solo el sistema. */
  ia: ClienteIa | null =
    process.env.OPENAI_API_KEY && process.env.WHATSAPP_IA === 'true'
      ? new OpenAiRedactor(
          process.env.OPENAI_API_KEY,
          process.env.OPENAI_MODEL || 'gpt-5-nano',
        )
      : null;

  /** Qué modelo, color y numeración va eligiendo cada cliente en la conversación. */
  private readonly contextos = new Contextos();

  /** Quién escribió hace poco: el primer mensaje de cada conversación lleva presentación. */
  private readonly conversaciones = new Conversaciones();

  /** Segundos que se espera por más mensajes del mismo cliente antes de contestar (0 = no agrupar). */
  private readonly agrupador = new AgrupadorMensajes(
    Number(process.env.WHATSAPP_ESPERA_MS ?? 4000),
  );

  constructor(
    @InjectRepository(Zapato) private zapatos: Repository<Zapato>,
    @InjectRepository(Inventario) private inventario: Repository<Inventario>,
  ) {}

  /**
   * Punto de entrada del webhook: junta los mensajes seguidos del mismo cliente y contesta una
   * sola vez. Devuelve '' cuando otro mensaje más nuevo del cliente contestará por éste.
   */
  async recibir(mensaje: string, remitente = ''): Promise<string> {
    const clave = this.claveDe(remitente);
    const juntos = await this.agrupador.juntar(clave, mensaje.trim());
    if (juntos === null) return '';

    // Primer mensaje de la conversación: siempre se presenta, según sea saludo o pregunta directa.
    const esNueva = this.conversaciones.registrar(clave);
    const tipo = tipoDeMensaje(juntos);
    if (esNueva && tipo === 'saludo') return conPresentacion('saludo', '');
    const respuesta = await this.responder(juntos, remitente);
    return esNueva ? conPresentacion('consulta', respuesta) : respuesta;
  }

  async responder(mensaje: string, remitente = ''): Promise<string> {
    const texto = mensaje.trim().slice(0, MAX_TEXTO);
    if (!texto) return AYUDA;
    const clave = this.claveDe(remitente);
    // La dirección solo se da cuando el cliente la pide.
    const direccion = pideUbicacion(texto) ? UBICACION : '';
    const con = (cuerpo: string) =>
      direccion ? `${direccion}\n\n${cuerpo}` : cuerpo;
    try {
      const productos = await this.zapatos.find({
        relations: ['precioRangos'],
        select: { id: true, nombre: true, modelo: true, precioPublico: true },
      });
      let encontrados = buscarModelos(texto, productos);
      // Solo pregunta dónde están: se da la dirección y no se retoma la pregunta anterior.
      if (direccion && !encontrados.length) return direccion;
      const contexto = this.contextos.get(clave);
      // «café», «16» o «15 al 17» sin nombrar el modelo: se toma como respuesta a la pregunta anterior.
      if (
        !encontrados.length &&
        contexto &&
        tipoDeMensaje(texto) !== 'saludo'
      ) {
        const previo = productos.find((p) => p.id === contexto.zapatoId);
        if (previo) encontrados = [previo];
      }
      if (!encontrados.length) {
        if (direccion) return direccion;
        return /^(hola|buenas|buenos|info|ayuda|menu)\b/i.test(texto)
          ? AYUDA
          : SIN_RESULTADO;
      }
      if (encontrados.length > 1) return con(respuestaVarios(encontrados));

      const zapato = productos.find((p) => p.id === encontrados[0].id)!;
      const filas = await this.inventario.find({
        where: { zapatoId: zapato.id },
        relations: ['color'],
      });
      const rangos = zapato.precioRangos ?? [];
      const base = Number(zapato.precioPublico);
      const ficha = armarFicha(
        filas.map((f) => ({
          talla: f.talla,
          cantidad: f.cantidad,
          color: f.color?.nombre,
        })),
        rangos,
        base,
      );
      const memoria =
        contexto && contexto.zapatoId === zapato.id ? contexto : null;
      const paso = pasoConversacion(
        zapato,
        ficha,
        rangos,
        base,
        texto,
        memoria,
        paginaDe(zapato),
      );
      this.contextos.set(clave, {
        zapatoId: zapato.id,
        color: paso.color,
        linkEnviado: paso.linkEnviado,
        talla: paso.talla,
      });
      // Las preguntas guiadas y los textos con link salen tal cual; la IA solo da naturalidad al resto.
      const cuerpo =
        paso.guiada || paso.texto.includes('http')
          ? paso.texto
          : await this.pulir(paso.texto, texto, remitente);
      return con(cuerpo);
    } catch (e) {
      // Sin detalles ni mensajes del cliente en el registro.
      this.logger.error(`Consulta de WhatsApp: ${(e as Error).message}`);
      return 'Tuvimos un problema para consultar las existencias. ¿Me escribes de nuevo en un momento? 🙏';
    }
  }

  /** Clave de un cliente sin guardar su número. */
  private claveDe(remitente: string) {
    return createHash('sha256')
      .update(remitente || 'anonimo')
      .digest('hex');
  }

  /** La IA da naturalidad a la respuesta del sistema; si inventa algo, se manda la del sistema. */
  private async pulir(datos: string, mensaje: string, remitente: string) {
    if (!this.ia || !this.permitirIa(remitente)) return datos;
    try {
      const texto = await this.ia.redactar(datos, mensaje);
      if (texto && respuestaConfiable(texto, datos, mensaje)) return texto;
      this.logger.warn(
        'Respuesta de la IA descartada: no coincide con los datos',
      );
    } catch (e) {
      this.logger.warn(`IA no disponible: ${(e as Error).message}`);
    }
    return datos;
  }

  /** Cuenta por cliente (solo un resumen del número, nunca el número) y por hora. */
  private permitirIa(remitente: string) {
    const id = createHash('sha256')
      .update(remitente || 'anonimo')
      .digest('hex');
    const ahora = Date.now();
    for (const [k, v] of this.usos)
      if (ahora - v.desde > 3600000) this.usos.delete(k);
    const u = this.usos.get(id) ?? { n: 0, desde: ahora };
    u.n++;
    this.usos.set(id, u);
    return u.n <= MAX_IA_POR_HORA;
  }
}
