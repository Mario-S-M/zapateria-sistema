import { Logger } from '@nestjs/common';

const URL_CONTENIDO = 'https://content.twilio.com/v1/Content';
const MAX_BOTONES = 3;

export const PLANTILLA_AVISO_SEMANA = 'zap_aviso_semana_v1';
export const PLANTILLA_AVISO_HOY = 'zap_aviso_vence_hoy_v1';
export const PLANTILLA_CUPON = 'zap_cupon_v1';
export const PLANTILLA_CUPON_RESTANTE = 'zap_cupon_restante_v1';

/** Base pública de las imágenes de los QR; la plantilla de cupón lleva solo el nombre del archivo. */
export const BASE_QR = `${(process.env.PUBLIC_API_URL || 'https://api.aragorn-system.com').replace(/\/+$/, '')}/uploads/cupones/`;

/**
 * Avisos de apartado. Variables: 1 = nombre, 2 = folio, 3 = fecha de vencimiento,
 * 4 = total abonado, 5 = abonos en una línea, 6 = saldo, 7 = frase de cuánto abonar para
 * extender (o que ya no puede extenderse). Sin saltos de línea dentro de las variables.
 */
export const TEXTO_AVISO_SEMANA =
  'Hola {{1}}, tu apartado {{2}} en Zapatería La Prodigiosa vence en una semana, el {{3}}. Llevas abonado ${{4}}: {{5}}. Saldo pendiente: ${{6}}. {{7}} Si no se liquida a tiempo, el apartado se cancela y lo abonado queda en un cupón de 6 meses. Plan de Ayala 700, Centro, Morelia.';
export const TEXTO_AVISO_HOY =
  'Hola {{1}}, tu apartado {{2}} en Zapatería La Prodigiosa vence hoy, {{3}}. Llevas abonado ${{4}}: {{5}}. Saldo pendiente: ${{6}}. {{7}} Si no se liquida hoy, el apartado se cancela y lo abonado queda en un cupón de 6 meses que te mandamos por aquí. Plan de Ayala 700, Centro, Morelia.';

/**
 * Cupones (con la imagen del QR). Variables: 1 = nombre, 2 = monto, 3 = vigencia, 4 = código,
 * 5 = nombre del archivo del QR (va dentro de la dirección de la imagen).
 */
export const TEXTO_CUPON =
  'Hola {{1}}, tu apartado en Zapatería La Prodigiosa venció y se canceló. Lo que abonaste quedó en un cupón de ${{2}}, válido hasta el {{3}}. Preséntalo en la tienda con este código QR ({{4}}). Quien lo presente puede usarlo. Plan de Ayala 700, Centro, Morelia.';
export const TEXTO_CUPON_RESTANTE =
  'Hola {{1}}, gracias por tu compra en Zapatería La Prodigiosa. Te quedó un saldo a favor de ${{2}} en un cupón válido hasta el {{3}}. Preséntalo en la tienda con este código QR ({{4}}). Quien lo presente puede usarlo. Plan de Ayala 700, Centro, Morelia.';

export interface DefinicionPlantilla {
  nombre: string;
  /** Valores de ejemplo: Meta los usa para revisar la plantilla. */
  variables: Record<string, string>;
  /** Contenido de Twilio (`types`). */
  types: Record<string, unknown>;
}

const EJEMPLO_AVISO: Record<string, string> = {
  '1': 'María',
  '2': 'AP-000123',
  '3': '12 de enero de 2027',
  '4': '50.00',
  '5': '1) 12/12/26 13:06 $50.00',
  '6': '240.00',
  '7': 'Si abonas $120.00 o más, se extiende 1 semana (solo se puede una vez).',
};
const EJEMPLO_CUPON: Record<string, string> = {
  '1': 'María',
  '2': '50.00',
  '3': '12 de junio de 2027',
  '4': 'CUP-7K2M9XQ4TD8R',
  '5': 'CUP-7K2M9XQ4TD8R.png',
};
const BOTONES_AVISO = [
  { title: 'Ver mi apartado', id: 'apartado:ver' },
  { title: '¿Cómo abono?', id: 'apartado:abonar' },
];

/** Las 4 plantillas del módulo de apartados y cupones. */
export const DEFINICIONES: DefinicionPlantilla[] = [
  {
    nombre: PLANTILLA_AVISO_SEMANA,
    variables: EJEMPLO_AVISO,
    types: {
      'twilio/quick-reply': {
        body: TEXTO_AVISO_SEMANA,
        actions: BOTONES_AVISO,
      },
    },
  },
  {
    nombre: PLANTILLA_AVISO_HOY,
    variables: EJEMPLO_AVISO,
    types: {
      'twilio/quick-reply': { body: TEXTO_AVISO_HOY, actions: BOTONES_AVISO },
    },
  },
  {
    nombre: PLANTILLA_CUPON,
    variables: EJEMPLO_CUPON,
    // Imagen + texto: `twilio/media` lleva `body` y la lista `media` (la dirección admite variables).
    types: {
      'twilio/media': { body: TEXTO_CUPON, media: [`${BASE_QR}{{5}}`] },
    },
  },
  {
    nombre: PLANTILLA_CUPON_RESTANTE,
    variables: EJEMPLO_CUPON,
    types: {
      'twilio/media': {
        body: TEXTO_CUPON_RESTANTE,
        media: [`${BASE_QR}{{5}}`],
      },
    },
  },
];

/**
 * Plantillas de botones de respuesta rápida (1 a 3 botones) en Twilio. Se buscan por nombre y,
 * si no existen, se crean la primera vez. Dentro de las 24 h de un mensaje del cliente WhatsApp
 * no exige aprobación. Solo se tocan las que empiezan con «zap_opciones_»: la cuenta tiene
 * plantillas de otros proyectos.
 */
export class Plantillas {
  private readonly logger = new Logger(Plantillas.name);
  private readonly cache = new Map<number, Promise<string>>();

  /** SID de la plantilla con `n` botones. Si algo falla, no se guarda el error para reintentar. */
  botones(n: number, accountSid: string, token: string): Promise<string> {
    const cuantos = Math.min(Math.max(n, 1), MAX_BOTONES);
    let p = this.cache.get(cuantos);
    if (!p) {
      p = this.buscarOCrear(cuantos, accountSid, token);
      this.cache.set(cuantos, p);
      p.catch((e: Error) => {
        this.cache.delete(cuantos);
        this.logger.warn(
          `No se pudo preparar la plantilla de botones: ${e.message}`,
        );
      });
    }
    return p;
  }

  private auth(accountSid: string, token: string) {
    return `Basic ${Buffer.from(`${accountSid}:${token}`).toString('base64')}`;
  }

  /** SID de la plantilla con ese nombre, o null si no existe. */
  async buscar(
    nombre: string,
    accountSid: string,
    token: string,
  ): Promise<string | null> {
    let url: string | null = `${URL_CONTENIDO}?PageSize=100`;
    for (let i = 0; url && i < 10; i++) {
      const res = await fetch(url, {
        headers: { Authorization: this.auth(accountSid, token) },
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error(`Twilio respondió ${res.status}`);
      const json = (await res.json()) as {
        contents?: { sid: string; friendly_name: string }[];
        meta?: { next_page_url?: string | null };
      };
      const hallada = json.contents?.find((c) => c.friendly_name === nombre);
      if (hallada) return hallada.sid;
      url = json.meta?.next_page_url ?? null;
    }
    return null;
  }

  private async buscarOCrear(n: number, accountSid: string, token: string) {
    const nombre = `zap_opciones_v1_${n}`;
    const hallada = await this.buscar(nombre, accountSid, token);
    return hallada ?? this.crear(nombre, n, accountSid, token);
  }

  // ── Plantillas de apartados y cupones (Meta debe aprobarlas) ───────────────

  /**
   * Crea (si no existe) la plantilla y devuelve su SID. Crearla NO la manda a Meta: eso lo
   * hace `enviarAAprobacion`, solo cuando el dueño lo pide.
   */
  async asegurar(
    def: DefinicionPlantilla,
    accountSid: string,
    token: string,
  ): Promise<string> {
    const existente = await this.buscar(def.nombre, accountSid, token);
    if (existente) return existente;
    const res = await fetch(URL_CONTENIDO, {
      method: 'POST',
      headers: {
        Authorization: this.auth(accountSid, token),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        friendly_name: def.nombre,
        language: 'es',
        variables: def.variables,
        types: def.types,
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok)
      throw new Error(`Twilio respondió ${res.status} al crear la plantilla`);
    const json = (await res.json()) as { sid?: string };
    if (!json.sid) throw new Error('Twilio no devolvió la plantilla');
    return json.sid;
  }

  /** SID de la plantilla solo si Meta ya la aprobó; si no, lanza el motivo. */
  async sidAprobada(
    nombre: string,
    accountSid: string,
    token: string,
  ): Promise<string> {
    const sid = await this.buscar(nombre, accountSid, token);
    if (!sid) throw new Error(`La plantilla ${nombre} no está creada`);
    const { estado } = await this.estadoAprobacion(sid, accountSid, token);
    if (estado !== 'approved') {
      throw new Error(
        `La plantilla ${nombre} aún no está aprobada por Meta (${estado})`,
      );
    }
    return sid;
  }

  /** Manda la plantilla a revisión de Meta (categoría de utilidad: aviso sobre un trámite). */
  async enviarAAprobacion(
    sid: string,
    nombre: string,
    accountSid: string,
    token: string,
  ): Promise<void> {
    const res = await fetch(
      `${URL_CONTENIDO}/${sid}/ApprovalRequests/whatsapp`,
      {
        method: 'POST',
        headers: {
          Authorization: this.auth(accountSid, token),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: nombre, category: 'UTILITY' }),
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!res.ok)
      throw new Error(`Twilio respondió ${res.status} al pedir la aprobación`);
  }

  /** Estado de la revisión de Meta: unsubmitted, received, pending, approved, rejected… */
  async estadoAprobacion(
    sid: string,
    accountSid: string,
    token: string,
  ): Promise<{ estado: string; motivo?: string }> {
    const res = await fetch(`${URL_CONTENIDO}/${sid}/ApprovalRequests`, {
      headers: { Authorization: this.auth(accountSid, token) },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`Twilio respondió ${res.status}`);
    const json = (await res.json()) as {
      whatsapp?: { status?: string; rejection_reason?: string };
    };
    return {
      estado: json.whatsapp?.status ?? 'unsubmitted',
      motivo: json.whatsapp?.rejection_reason || undefined,
    };
  }

  /** Variables: 1 = cuerpo; 2..n+1 = títulos; n+2..2n+1 = ids de cada botón. */
  private async crear(
    nombre: string,
    n: number,
    accountSid: string,
    token: string,
  ) {
    const variables: Record<string, string> = { '1': '¿Cuál te gusta?' };
    const acciones: { title: string; id: string }[] = [];
    for (let i = 0; i < n; i++) {
      variables[String(2 + i)] = `Opción ${i + 1}`;
      variables[String(2 + n + i)] = `opc:${i + 1}`;
      acciones.push({ title: `{{${2 + i}}}`, id: `{{${2 + n + i}}}` });
    }
    const res = await fetch(URL_CONTENIDO, {
      method: 'POST',
      headers: {
        Authorization: this.auth(accountSid, token),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        friendly_name: nombre,
        language: 'es',
        variables,
        types: { 'twilio/quick-reply': { body: '{{1}}', actions: acciones } },
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok)
      throw new Error(`Twilio respondió ${res.status} al crear la plantilla`);
    const json = (await res.json()) as { sid?: string };
    if (!json.sid) throw new Error('Twilio no devolvió la plantilla');
    return json.sid;
  }
}

/** Variables de la plantilla de `botones.length` botones. */
export function variablesDeBotones(
  texto: string,
  botones: { titulo: string; id: string }[],
): Record<string, string> {
  const n = botones.length;
  const v: Record<string, string> = { '1': texto.slice(0, 1000) };
  botones.forEach((b, i) => {
    v[String(2 + i)] = b.titulo.slice(0, 20);
    v[String(2 + n + i)] = b.id.slice(0, 128);
  });
  return v;
}
