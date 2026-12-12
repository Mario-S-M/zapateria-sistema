import { createHash } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Inventario } from '../entities/inventario.entity';
import { Zapato } from '../entities/zapato.entity';
import { Apartado, EstadoApartado } from '../entities/apartado.entity';
import { diezDigitos } from '../apartado/reglas';
import {
  BOTON_COMO_ABONAR,
  COMO_ABONAR,
  pideApartado,
  pideCupon,
  SIN_APARTADO,
  SIN_CUPON,
  textoApartados,
  textoCupones,
} from './apartado.bot';
import { CuponesService } from '../cupones/cupones.service';
import { TipoEntrega, ZonaEntrega } from '../entities/pedido.entity';
import { PedidoService } from '../pedido/pedido.service';
import { armarFicha, precioParaTalla } from '../publicacion/ficha';
import { AgrupadorMensajes } from './agrupar';
import {
  buscarAlternativas,
  buscarOpciones,
  colorDe,
  Criterios,
  extraerCriterios,
  hayBusqueda,
  opcionesDeZapatos,
} from './catalogo';
import { CatalogoService } from './catalogo.service';
import {
  AYUDA,
  buscarModelos,
  pasoConversacion,
  pideUbicacion,
  respuestaVarios,
  SIN_RESULTADO,
  sinAcentos,
  UBICACION,
} from './consulta';
import { Contextos, paginaDe } from './contexto';
import { ClienteIa, OpenAiRedactor, respuestaConfiable } from './ia';
import { Salida, salidasDeOpciones, zapatoDeBoton } from './opciones';
import {
  avanzar,
  BOTON,
  Borrador,
  iniciar,
  Mensaje,
  PREFIJO_PEDIDO,
} from './pedido.flow';
import {
  conPresentacion,
  Conversaciones,
  PRESENTACION,
  tipoDeMensaje,
} from './presentacion';
import {
  ClienteVision,
  criteriosDeFoto,
  descargarImagen,
  OpenAiVision,
} from './vision';

const MAX_TEXTO = 600;
/** Mensajes con IA por cliente y hora: tope para que nadie gaste el saldo. */
const MAX_IA_POR_HORA = 15;
/** Fotos que se analizan por cliente y hora. */
const MAX_FOTOS_POR_HORA = 6;

/** Lo que el bot contesta: un texto (por TwiML) o varios mensajes con fotos y botones (por la API). */
export type Respuesta = string | Salida[];

/** Una foto que mandó el cliente. */
export interface FotoEntrante {
  url: string;
  accountSid: string;
  /** Texto que escribió junto con la foto, si lo hay. */
  texto?: string;
}

const ORDINALES: Record<string, number> = {
  primera: 1,
  primero: 1,
  segunda: 2,
  segundo: 2,
  tercera: 3,
  tercero: 3,
};

/** «2», «la 2», «opción 2» o «la segunda»: cuál de las opciones ofrecidas eligió (1 a 3). */
/** «más», «otras» o «ver más opciones»: quiere ver las siguientes opciones. */
export function pideMas(texto: string): boolean {
  const t = texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return /^(?:ver |quiero ver |muestrame |ensename |dame |manda |mandame )?(?:mas|otras|otros|otra|otro)(?: opciones| modelos| fotos)?$/.test(
    t,
  );
}

export function opcionElegida(texto: string): number | null {
  const t = texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const m =
    /^(?:quiero |me gusta |dame |me quedo con )?(?:la |el |opcion |numero |esa |ese )?([123])$/.exec(
      t,
    ) ??
    /^(?:quiero |me gusta |dame |me quedo con )?(?:la |el |opcion |esa |ese )?(primera|primero|segunda|segundo|tercera|tercero)$/.exec(
      t,
    );
  if (!m) return null;
  return ORDINALES[m[1]] ?? Number(m[1]);
}

/** Contesta por WhatsApp con las existencias y precios reales de la tienda. */
@Injectable()
export class WhatsappService {
  private readonly logger = new Logger(WhatsappService.name);
  private readonly usos = new Map<string, { n: number; desde: number }>();
  private readonly fotos = new Map<string, { n: number; desde: number }>();
  /** Se arma con OPENAI_API_KEY y WHATSAPP_IA=true; sin eso contesta solo el sistema. */
  ia: ClienteIa | null =
    process.env.OPENAI_API_KEY && process.env.WHATSAPP_IA === 'true'
      ? new OpenAiRedactor(
          process.env.OPENAI_API_KEY,
          process.env.OPENAI_MODEL || 'gpt-5-nano',
        )
      : null;

  /** Reconoce el calzado de las fotos; se apaga con WHATSAPP_VISION=false. */
  vision: ClienteVision | null =
    process.env.OPENAI_API_KEY &&
    process.env.WHATSAPP_IA === 'true' &&
    process.env.WHATSAPP_VISION !== 'false'
      ? new OpenAiVision(
          process.env.OPENAI_API_KEY,
          process.env.OPENAI_MODEL || 'gpt-5-nano',
        )
      : null;

  /** Se puede cambiar en pruebas. */
  descargar = descargarImagen;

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
    private readonly catalogo: CatalogoService,
    @Optional() private readonly pedidos?: PedidoService,
    @Optional()
    @InjectRepository(Apartado)
    private readonly apartados?: Repository<Apartado>,
    @Optional() private readonly cupones?: CuponesService,
  ) {}

  /** Cupones activos del número que escribe. */
  private async respuestaCupones(remitente: string): Promise<string> {
    if (!this.cupones || !remitente) return SIN_CUPON;
    const activos = await this.cupones.listarActivosPorTelefono(
      diezDigitos(remitente),
    );
    return activos.length ? textoCupones(activos) : SIN_CUPON;
  }

  /** Apartados activos del número que escribe (se busca por sus últimos 10 dígitos). */
  private async respuestaApartado(
    remitente: string,
    comoAbonar = false,
  ): Promise<string> {
    if (!this.apartados || !remitente) return SIN_APARTADO;
    const activos = await this.apartados.find({
      where: {
        clienteTelefono: diezDigitos(remitente),
        estado: EstadoApartado.ACTIVO,
      },
      relations: ['items', 'items.zapato', 'abonos'],
      order: { fecha: 'DESC' },
      take: 3,
    });
    if (!activos.length) return SIN_APARTADO;
    const resumen = textoApartados(activos);
    return comoAbonar ? `${resumen}\n\n${COMO_ABONAR}` : resumen;
  }

  /**
   * Punto de entrada del webhook: junta los mensajes seguidos del mismo cliente y contesta una
   * sola vez. Devuelve '' cuando otro mensaje más nuevo del cliente contestará por éste.
   */
  async recibir(mensaje: string, remitente = ''): Promise<Respuesta> {
    const clave = this.claveDe(remitente);
    const juntos = await this.agrupador.juntar(clave, mensaje.trim());
    if (juntos === null) return '';

    // Primer mensaje de la conversación: siempre se presenta, según sea saludo o pregunta directa.
    const esNueva = this.conversaciones.registrar(clave);
    const tipo = tipoDeMensaje(juntos);
    if (esNueva && tipo === 'saludo') return conPresentacion('saludo', '');
    const respuesta = await this.responder(juntos, remitente);
    return esNueva ? this.conPresentacion(respuesta) : respuesta;
  }

  /** El cliente tocó un botón (por ejemplo, «1 · Paola 3200»). */
  async recibirBoton(
    payload: string,
    textoBoton: string,
    remitente = '',
  ): Promise<Respuesta> {
    if (payload?.startsWith('apartado:')) {
      return this.respuestaApartado(remitente, payload === BOTON_COMO_ABONAR);
    }
    if (payload?.startsWith(PREFIJO_PEDIDO)) {
      return this.botonDePedido(payload, this.claveDe(remitente), remitente);
    }
    const zapatoId = zapatoDeBoton(payload);
    if (!zapatoId) return this.recibir(textoBoton, remitente);
    const clave = this.claveDe(remitente);
    const esNueva = this.conversaciones.registrar(clave);
    const respuesta = await this.elegirOpcion(zapatoId, clave, remitente);
    return esNueva ? this.conPresentacion(respuesta) : respuesta;
  }

  /**
   * El cliente mandó una foto: se reconoce el tipo y color del calzado y se le ofrecen
   * opciones parecidas del inventario, con foto. Lo que se le dice sale solo de datos validados.
   */
  async recibirFoto(foto: FotoEntrante, remitente = ''): Promise<Respuesta> {
    const clave = this.claveDe(remitente);
    const esNueva = this.conversaciones.registrar(clave);
    const respuesta = await this.analizarFoto(foto, clave);
    return esNueva ? this.conPresentacion(respuesta) : respuesta;
  }

  private async analizarFoto(
    foto: FotoEntrante,
    clave: string,
  ): Promise<Respuesta> {
    const gracias = '¡Gracias por compartir la foto! 📸';
    const sinReconocer = `${gracias} Por ahora no logro ver bien el calzado. ¿Me cuentas qué tipo de calzado buscas (bota, tenis, sandalia…), el color y la talla? Con gusto te ayudo 😊`;
    const token = process.env.TWILIO_AUTH_TOKEN;
    if (!this.vision || !token || !this.permitirFoto(clave))
      return sinReconocer;
    try {
      const imagen = await this.descargar(foto.url, foto.accountSid, token);
      if (!imagen) return sinReconocer;
      const analisis = await this.vision.analizar(imagen);
      if (
        !analisis?.esCalzado ||
        (!analisis.tipo && !analisis.colores.length)
      ) {
        return sinReconocer;
      }
      const criterios = criteriosDeFoto(analisis);
      // Si escribió algo junto con la foto («en talla 27»), se toma de ahí.
      if (foto.texto) {
        const extra = extraerCriterios(
          foto.texto,
          await this.catalogo.colores(),
        );
        if (extra.talla !== null) criterios.talla = extra.talla;
        if (extra.tipo) criterios.tipo = extra.tipo;
      }
      return await this.opciones(clave, criterios, 'foto');
    } catch (e) {
      this.logger.warn(`No se pudo analizar la foto: ${(e as Error).message}`);
      return sinReconocer;
    }
  }

  /** Busca opciones en el inventario y las deja listas para mostrar con foto y botones. */
  private async opciones(
    clave: string,
    criterios: Criterios,
    origen: 'texto' | 'foto' | 'modelos',
    ids?: string[],
    desde = 0,
  ): Promise<Salida[]> {
    const filas = await this.catalogo.filas();
    const previo = this.contextos.get(clave);
    const vistasAntes = desde > 0 ? (previo?.vistas ?? []) : [];
    let resultado = ids
      ? opcionesDeZapatos(ids, filas)
      : buscarOpciones(criterios, filas, 3, desde);
    if (desde > 0 && !resultado.opciones.length) {
      // Ya se vio todo lo que coincide: se ofrecen alternativas parecidas, nunca un «ya no hay».
      resultado = buscarAlternativas(criterios, filas, [
        ...vistasAntes,
        ...(previo?.ofrecidas ?? []),
      ]);
      if (!resultado.opciones.length) {
        return [
          {
            tipo: 'texto',
            texto:
              'Esas son todas las que coinciden con lo que me pides 😊 Cuéntame, ¿buscabas algo diferente? Dime el color, el estilo o para qué lo quieres y busco otras.',
          },
        ];
      }
    }
    this.contextos.set(clave, {
      zapatoId: '',
      color: null,
      linkEnviado: false,
      talla: criterios.talla,
      criterios,
      ofrecidas: resultado.opciones.map((o) => o.zapatoId),
      desde,
      vistas: [
        ...vistasAntes,
        ...(desde > 0 ? (previo?.ofrecidas ?? []) : []),
        ...resultado.opciones.map((o) => o.zapatoId),
      ],
    });
    return salidasDeOpciones(criterios, resultado, origen, (r) =>
      this.catalogo.urlFoto(r),
    );
  }

  /**
   * Antes de mostrar opciones se pide la numeración y el color: hay modelos que sí vienen en
   * ciertas tallas y otros que no, y así solo se ofrece lo que de verdad le sirve.
   */
  private async avanzarBusqueda(
    clave: string,
    criterios: Criterios,
    preguntoTalla: boolean,
    preguntoColor: boolean,
    omitir: boolean,
  ): Promise<Respuesta> {
    const pregunta = (texto: string, talla: boolean, color: boolean) => {
      this.contextos.set(clave, {
        zapatoId: '',
        color: null,
        linkEnviado: false,
        talla: criterios.talla,
        criterios,
        buscando: { criterios, preguntoTalla: talla, preguntoColor: color },
      });
      return texto;
    };
    // Niña o niño y el número son obligatorios («cualquiera» no sirve): sin ellos se mezclarían modelos.
    if (criterios.publico === 'infantil' && !criterios.genero) {
      return pregunta(
        omitir
          ? 'Necesito saber para quién es para mostrarte lo correcto 😊 ¿Es para niña o para niño?'
          : '¡Claro! 😊 ¿Es para niña o para niño?',
        preguntoTalla,
        preguntoColor,
      );
    }
    if (criterios.talla === null) {
      return pregunta(
        omitir || preguntoTalla
          ? 'Necesito el número para mostrarte solo lo que sí tengo en tu talla 😊 ¿Qué número buscas?'
          : '¡Claro! 😊 ¿En qué número lo necesitas? Así te muestro solo lo que sí tengo en tu talla 👟',
        true,
        preguntoColor,
      );
    }
    if (!omitir && criterios.color === null && !preguntoColor) {
      return pregunta(
        'Perfecto 👌 ¿Algún color en especial? Si te da igual, dime «cualquiera».',
        preguntoTalla,
        true,
      );
    }
    return await this.opciones(clave, criterios, 'texto');
  }

  /** El cliente eligió uno de los calzados ofrecidos: se sigue con color y numeración. */
  private async elegirOpcion(
    zapatoId: string,
    clave: string,
    remitente: string,
  ): Promise<Respuesta> {
    const previo = this.contextos.get(clave);
    try {
      const zapato = await this.zapatos.findOne({
        where: { id: zapatoId },
        relations: ['precioRangos'],
      });
      if (!zapato) return SIN_RESULTADO;
      const criterios = previo?.criterios;
      const ficha = await this.fichaDe(zapato);
      // El color que ya había pedido se conserva; la talla, si la dio, se confirma de una vez.
      const color = colorDe(ficha.colores, criterios?.color ?? null);
      const texto = criterios?.talla != null ? `talla ${criterios.talla}` : '';
      return await this.paso(zapato, ficha, texto, clave, remitente, {
        color,
        linkEnviado: false,
        talla: criterios?.talla ?? null,
      });
    } catch (e) {
      this.logger.error(`Opción elegida: ${(e as Error).message}`);
      return 'Tuvimos un problema para consultar las existencias. ¿Me escribes de nuevo en un momento? 🙏';
    }
  }

  private async fichaDe(zapato: Zapato) {
    const filas = await this.inventario.find({
      where: { zapatoId: zapato.id },
      relations: ['color'],
    });
    return armarFicha(
      filas.map((f) => ({
        talla: f.talla,
        cantidad: f.cantidad,
        color: f.color?.nombre,
      })),
      zapato.precioRangos ?? [],
      Number(zapato.precioPublico),
    );
  }

  /** Un paso de la conversación sobre un calzado ya elegido. */
  private async paso(
    zapato: Zapato,
    ficha: Awaited<ReturnType<WhatsappService['fichaDe']>>,
    texto: string,
    clave: string,
    remitente: string,
    memoria: {
      color: string | null;
      linkEnviado: boolean;
      talla?: number | null;
    } | null,
  ): Promise<Respuesta> {
    const paso = pasoConversacion(
      zapato,
      ficha,
      zapato.precioRangos ?? [],
      Number(zapato.precioPublico),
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
    // Hay ese número en ese color: se ofrece pedirlo con botones.
    if (paso.disponible && paso.color) {
      return [
        {
          tipo: 'botones',
          texto: paso.texto.replace(
            '¿Te ayudo con algo más? 😊',
            '¿Lo quieres pedir? 👇',
          ),
          botones: [
            { titulo: 'Quiero pedirlo', id: BOTON.iniciar },
            { titulo: 'Seguir viendo', id: BOTON.otros },
          ],
        },
      ];
    }
    // Las preguntas guiadas y los textos con link salen tal cual; la IA solo da naturalidad al resto.
    return paso.guiada || paso.texto.includes('http')
      ? paso.texto
      : await this.pulir(paso.texto, texto, remitente);
  }

  /** Antepone la presentación a la primera respuesta de la conversación. */
  private conPresentacion(r: Respuesta): Respuesta {
    if (typeof r === 'string') return conPresentacion('consulta', r);
    const [primera, ...resto] = r;
    return primera?.tipo === 'texto'
      ? [{ tipo: 'texto', texto: `${PRESENTACION} ${primera.texto}` }, ...resto]
      : [{ tipo: 'texto', texto: PRESENTACION }, ...r];
  }

  async responder(mensaje: string, remitente = ''): Promise<Respuesta> {
    const texto = mensaje.trim().slice(0, MAX_TEXTO);
    if (!texto) return AYUDA;
    const clave = this.claveDe(remitente);
    if (pideApartado(texto)) return this.respuestaApartado(remitente);
    if (pideCupon(texto)) return this.respuestaCupones(remitente);
    // La dirección solo se da cuando el cliente la pide.
    const direccion = pideUbicacion(texto) ? UBICACION : '';
    const con = (r: Respuesta): Respuesta => {
      if (!direccion) return r;
      return typeof r === 'string'
        ? `${direccion}\n\n${r}`
        : [{ tipo: 'texto', texto: direccion }, ...r];
    };
    try {
      const productos = await this.zapatos.find({
        relations: ['precioRangos'],
        select: { id: true, nombre: true, modelo: true, precioPublico: true },
      });
      let encontrados = buscarModelos(texto, productos);
      // «18» o «15 al 17» a secas es la respuesta a «¿cuál es tu número?» del modelo que ya se
      // venía viendo, no el nombre de otro modelo que lleve ese número («dobdies 18-21»).
      const soloNumero =
        /^(?:del |en |talla |numero |el )?\d{1,2}(?:[.,]5| y medio)?$|^\d{1,2}(?:[.,]5)? (?:al?|-) \d{1,2}(?:[.,]5)?$/.test(
          sinAcentos(texto).trim(),
        );
      const enCurso = this.contextos.get(clave);
      if (soloNumero && enCurso?.zapatoId && encontrados.length) {
        const previo = productos.find((p) => p.id === enCurso.zapatoId);
        if (previo) encontrados = [previo];
      }
      // Solo pregunta dónde están: se da la dirección y no se retoma la pregunta anterior.
      if (direccion && !encontrados.length) return direccion;
      const contexto = this.contextos.get(clave);

      // Pedido a medias: lo que escribe es respuesta al paso en el que va.
      if (contexto?.pedido && tipoDeMensaje(texto) !== 'saludo') {
        return await this.pasoDePedido(
          contexto.pedido,
          texto,
          undefined,
          clave,
          remitente,
        );
      }

      // «más»: las siguientes opciones de la misma búsqueda.
      if (
        pideMas(texto) &&
        contexto?.criterios &&
        contexto.ofrecidas?.length &&
        hayBusqueda(contexto.criterios)
      ) {
        return con(
          await this.opciones(
            clave,
            contexto.criterios,
            'texto',
            undefined,
            (contexto.desde ?? 0) + contexto.ofrecidas.length,
          ),
        );
      }

      // «2» o «la segunda» después de ver las opciones con fotos.
      const numero = opcionElegida(texto);
      if (numero !== null && contexto?.ofrecidas?.[numero - 1]) {
        return con(
          await this.elegirOpcion(
            contexto.ofrecidas[numero - 1],
            clave,
            remitente,
          ),
        );
      }

      // Con una pregunta pendiente, una respuesta corta («18») no es un nombre de modelo.
      // Búsqueda a medias: el cliente contesta la numeración o el color que se le preguntó.
      if (
        contexto?.buscando &&
        (!encontrados.length || texto.split(/\s+/).length <= 3) &&
        tipoDeMensaje(texto) !== 'saludo'
      ) {
        const nuevo = extraerCriterios(texto, await this.catalogo.colores());
        const omitir =
          /\b(cualquier|da igual|me da igual|no se|lo que sea|todas|todos|sin preferencia)/.test(
            sinAcentos(texto),
          );
        if (omitir || nuevo.talla !== null || hayBusqueda(nuevo)) {
          const prev = contexto.buscando.criterios;
          const unidos: Criterios = {
            tipo: nuevo.tipo ?? prev.tipo,
            color: nuevo.color ?? prev.color,
            colorTexto: nuevo.colorTexto ?? prev.colorTexto,
            talla: nuevo.talla ?? prev.talla,
            publico: nuevo.publico ?? prev.publico,
            genero: nuevo.genero ?? prev.genero,
          };
          return con(
            await this.avanzarBusqueda(
              clave,
              unidos,
              contexto.buscando.preguntoTalla,
              contexto.buscando.preguntoColor,
              omitir,
            ),
          );
        }
      }

      // Ya se le mostraron opciones y dice algo más («en negro», «para trabajo», «del 20»):
      // se afina la búsqueda con todo lo que ya contó en la conversación.
      if (
        contexto?.criterios &&
        contexto.ofrecidas?.length &&
        !contexto.zapatoId &&
        !encontrados.length &&
        tipoDeMensaje(texto) !== 'saludo'
      ) {
        const nuevo = extraerCriterios(texto, await this.catalogo.colores());
        if (hayBusqueda(nuevo) || nuevo.talla !== null) {
          const prev = contexto.criterios;
          // Si cambia de qué busca (otro tipo, otro público o niña por niño), es una búsqueda
          // nueva: no se heredan el número ni el color de la anterior.
          const cambiaDeBusqueda =
            (!!nuevo.tipo && nuevo.tipo !== prev.tipo) ||
            (!!nuevo.publico && nuevo.publico !== prev.publico) ||
            (!!nuevo.genero && nuevo.genero !== prev.genero);
          if (cambiaDeBusqueda) {
            return con(
              await this.avanzarBusqueda(clave, nuevo, false, false, false),
            );
          }
          const unidos: Criterios = {
            tipo: nuevo.tipo ?? prev.tipo,
            color: nuevo.color ?? prev.color,
            colorTexto: nuevo.colorTexto ?? prev.colorTexto,
            talla: nuevo.talla ?? prev.talla,
            publico: nuevo.publico ?? prev.publico,
            genero: nuevo.genero ?? prev.genero,
            caracteristica: nuevo.caracteristica ?? prev.caracteristica,
          };
          // Número y color ya se preguntaron: no se vuelve a preguntar lo mismo.
          return con(
            await this.avanzarBusqueda(clave, unidos, true, true, false),
          );
        }
      }

      // «una bota negra en 27»: sin nombrar un modelo, se buscan opciones y se muestran con foto.
      if (!encontrados.length && tipoDeMensaje(texto) !== 'saludo') {
        const criterios = extraerCriterios(
          texto,
          await this.catalogo.colores(),
        );
        // Un color suelto («café», «y en negro») es respuesta a la pregunta anterior si hay una.
        if (
          hayBusqueda(criterios) &&
          (criterios.tipo !== null ||
            criterios.publico !== null ||
            criterios.genero != null ||
            !contexto)
        ) {
          return con(
            await this.avanzarBusqueda(clave, criterios, false, false, false),
          );
        }
      }

      // «café», «16» o «15 al 17» sin nombrar el modelo: se toma como respuesta a la pregunta anterior.
      if (
        !encontrados.length &&
        contexto?.zapatoId &&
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
      if (encontrados.length > 1) {
        // Varios con ese nombre: se muestran con foto y botones; sin existencias, solo la lista.
        const ids = encontrados.map((p) => p.id);
        const sinCriterios: Criterios = {
          tipo: null,
          color: null,
          colorTexto: null,
          talla: null,
          publico: null,
        };
        const salidas = await this.opciones(
          clave,
          sinCriterios,
          'modelos',
          ids,
        );
        return con(salidas.length > 1 ? salidas : respuestaVarios(encontrados));
      }

      const zapato = await this.zapatos.findOne({
        where: { id: encontrados[0].id },
        relations: ['precioRangos'],
      });
      if (!zapato) return SIN_RESULTADO;
      const ficha = await this.fichaDe(zapato);
      const memoria =
        contexto && contexto.zapatoId === zapato.id ? contexto : null;
      return con(
        await this.paso(zapato, ficha, texto, clave, remitente, memoria),
      );
    } catch (e) {
      // Sin detalles ni mensajes del cliente en el registro.
      this.logger.error(`Consulta de WhatsApp: ${(e as Error).message}`);
      return 'Tuvimos un problema para consultar las existencias. ¿Me escribes de nuevo en un momento? 🙏';
    }
  }

  /** Botones del pedido: «Quiero pedirlo», recoger o domicilio, confirmar o cancelar. */
  private async botonDePedido(
    payload: string,
    clave: string,
    remitente: string,
  ): Promise<Respuesta> {
    const contexto = this.contextos.get(clave);
    if (payload === BOTON.otros) {
      return '¡Claro! 😊 Cuéntame qué otro calzado buscas, o escribe «más» para ver otras opciones.';
    }
    if (payload === BOTON.iniciar) return this.iniciarPedido(clave);
    if (!contexto?.pedido) {
      return 'Ese pedido ya no está activo 😊 Dime qué calzado quieres y lo empezamos de nuevo.';
    }
    return this.pasoDePedido(contexto.pedido, '', payload, clave, remitente);
  }

  /** Toma el calzado que el cliente venía viendo (modelo, color y talla) y empieza su pedido. */
  private async iniciarPedido(clave: string): Promise<Respuesta> {
    const contexto = this.contextos.get(clave);
    const { zapatoId, color, talla } = contexto ?? {};
    const faltaDato =
      '¡Con gusto! 😊 Dime primero qué calzado, color y número quieres y lo pedimos.';
    if (!contexto || !zapatoId || !color || talla == null) return faltaDato;
    try {
      const zapato = await this.zapatos.findOne({
        where: { id: zapatoId },
        relations: ['precioRangos'],
      });
      const filas = await this.inventario.find({
        where: { zapatoId, talla },
        relations: ['color'],
      });
      const fila = filas.find(
        (f) => f.color?.nombre === color && f.cantidad > 0,
      );
      if (!zapato || !fila?.colorId) return faltaDato;
      const precio = precioParaTalla(
        talla,
        (zapato.precioRangos ?? []).map((r) => ({
          medidaInicio: Number(r.medidaInicio),
          medidaFin: Number(r.medidaFin),
          precioPublico: Number(r.precioPublico),
        })),
        Number(zapato.precioPublico),
      );
      const r = iniciar({
        zapatoId,
        colorId: fila.colorId,
        nombre: `${zapato.nombre} ${zapato.modelo}`.trim(),
        color,
        talla,
        precio,
      });
      this.contextos.set(clave, { ...contexto, pedido: r.borrador });
      return this.aSalidas(r.mensaje);
    } catch (e) {
      this.logger.error(
        `No se pudo iniciar el pedido: ${(e as Error).message}`,
      );
      return 'Tuvimos un problema para empezar tu pedido 🙏 ¿Me escribes de nuevo en un momento?';
    }
  }

  private aSalidas(m: Mensaje): Respuesta {
    return m.botones
      ? [{ tipo: 'botones', texto: m.texto, botones: m.botones }]
      : m.texto;
  }

  /** Un paso del pedido (texto o botón); al confirmar lo guarda y aparta el stock. */
  private async pasoDePedido(
    borrador: Borrador,
    texto: string,
    boton: string | undefined,
    clave: string,
    remitente: string,
  ): Promise<Respuesta> {
    const contexto = this.contextos.get(clave);
    const r = avanzar(borrador, texto, boton);
    const sinPedido = () => {
      if (contexto)
        this.contextos.set(clave, { ...contexto, pedido: undefined });
    };
    if (r.accion === 'cancelar') {
      sinPedido();
      return r.mensaje.texto;
    }
    if (r.accion === 'crear') {
      sinPedido();
      return this.crearPedido(r.borrador, remitente);
    }
    if (contexto)
      this.contextos.set(clave, { ...contexto, pedido: r.borrador });
    return this.aSalidas(r.mensaje);
  }

  private async crearPedido(
    b: Borrador,
    remitente: string,
  ): Promise<Respuesta> {
    if (!this.pedidos) {
      return 'Por ahora no puedo registrar pedidos por aquí 🙏 Un asesor te atiende en un momento.';
    }
    try {
      const domicilio = b.entrega === 'domicilio';
      const pedido = await this.pedidos.crear({
        clienteNombre: b.nombre ?? 'Cliente',
        clienteTelefono: remitente.replace(/^whatsapp:/, '') || null,
        tipoEntrega: domicilio ? TipoEntrega.DOMICILIO : TipoEntrega.TIENDA,
        zona: domicilio
          ? b.zona === 'local'
            ? ZonaEntrega.LOCAL
            : ZonaEntrega.NACIONAL
          : null,
        calle: b.calle ?? null,
        colonia: b.colonia ?? null,
        codigoPostal: b.cp ?? null,
        items: [
          {
            zapatoId: b.item.zapatoId,
            colorId: b.item.colorId,
            nombre: b.item.nombre,
            color: b.item.color,
            talla: b.item.talla,
            cantidad: 1,
            precioUnitario: b.item.precio,
          },
        ],
      });
      // Sin datos del cliente en el registro.
      this.logger.log(`Pedido nuevo ${pedido.folio}`);
      return domicilio
        ? `¡Listo, ${b.nombre}! 🎉 Tu pedido *${pedido.folio}* quedó registrado y tu calzado apartado.\nUn asesor te confirma el costo del envío y te manda por aquí el link de pago 😊`
        : `¡Listo, ${b.nombre}! 🎉 Tu pedido *${pedido.folio}* quedó apartado para que lo recojas en tienda.\nTe avisamos por aquí cuando esté todo listo 😊`;
    } catch (e) {
      if (e instanceof ConflictException) {
        return 'Uy, justo se acaba de agotar ese par 😕 Pero déjame ayudarte a buscar otro parecido: ¿lo quieres en otro color o en otro número?';
      }
      this.logger.error(`No se pudo crear el pedido: ${(e as Error).message}`);
      return 'Tuvimos un problema para registrar tu pedido 🙏 ¿Me escribes de nuevo en un momento?';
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
    return this.contar(this.usos, this.claveDe(remitente), MAX_IA_POR_HORA);
  }

  private permitirFoto(clave: string) {
    return this.contar(this.fotos, clave, MAX_FOTOS_POR_HORA);
  }

  private contar(
    mapa: Map<string, { n: number; desde: number }>,
    id: string,
    tope: number,
  ) {
    const ahora = Date.now();
    for (const [k, v] of mapa) if (ahora - v.desde > 3600000) mapa.delete(k);
    const u = mapa.get(id) ?? { n: 0, desde: ahora };
    u.n++;
    mapa.set(id, u);
    return u.n <= tope;
  }
}
