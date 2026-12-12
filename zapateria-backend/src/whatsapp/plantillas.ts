import { Logger } from '@nestjs/common';

const URL_CONTENIDO = 'https://content.twilio.com/v1/Content';
const MAX_BOTONES = 3;

export const PLANTILLA_RECORDATORIO = 'zap_recordatorio_apartado_v1';
/** Variables: 1 = nombre, 2 = folio, 3 = fecha de vencimiento, 4 = saldo pendiente. */
export const TEXTO_RECORDATORIO =
  'Hola {{1}}, te recordamos que tu apartado {{2}} en Zapatería La Prodigiosa vence el {{3}}. Saldo pendiente: ${{4}}. Pasa a liquidarlo y recogerlo, o abona más de $50 para extenderlo 30 días más. Plan de Ayala 700, Centro, Morelia.';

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

  // ── Recordatorio de apartado (plantilla que Meta debe aprobar) ──────────────

  /**
   * Crea (si no existe) la plantilla del recordatorio y devuelve su SID. Crearla NO la manda a
   * Meta: eso lo hace `enviarAAprobacion`, a propósito y una sola vez.
   */
  async recordatorioApartado(
    accountSid: string,
    token: string,
  ): Promise<string> {
    const existente = await this.buscar(
      PLANTILLA_RECORDATORIO,
      accountSid,
      token,
    );
    if (existente) return existente;
    const res = await fetch(URL_CONTENIDO, {
      method: 'POST',
      headers: {
        Authorization: this.auth(accountSid, token),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        friendly_name: PLANTILLA_RECORDATORIO,
        language: 'es',
        // Valores de ejemplo: Meta los usa para revisar la plantilla.
        variables: {
          '1': 'María',
          '2': 'AP-000123',
          '3': '11 de enero de 2027',
          '4': '830.00',
        },
        types: {
          'twilio/quick-reply': {
            body: TEXTO_RECORDATORIO,
            actions: [
              { title: 'Ver mi apartado', id: 'apartado:ver' },
              { title: '¿Cómo abono?', id: 'apartado:abonar' },
            ],
          },
        },
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok)
      throw new Error(`Twilio respondió ${res.status} al crear la plantilla`);
    const json = (await res.json()) as { sid?: string };
    if (!json.sid) throw new Error('Twilio no devolvió la plantilla');
    return json.sid;
  }

  /** Manda la plantilla a revisión de Meta (categoría de utilidad: aviso sobre un trámite). */
  async enviarAAprobacion(
    sid: string,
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
        body: JSON.stringify({
          name: PLANTILLA_RECORDATORIO,
          category: 'UTILITY',
        }),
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
