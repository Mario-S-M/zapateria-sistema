const SID_CUENTA = /^AC[0-9a-f]{32}$/i;
const SID_CONTENIDO = /^HX[0-9a-f]{32}$/i;
const NUMERO_WA = /^whatsapp:\+\d{8,15}$/;

export interface MensajeSaliente {
  accountSid: string;
  token: string;
  /** Nuestro número, «whatsapp:+1978…». */
  desde: string;
  /** El cliente, «whatsapp:+52…». */
  para: string;
  texto: string;
  /** Foto que acompaña al texto (dirección pública https). */
  mediaUrl?: string;
}

/** Mensaje con botones: se manda con una plantilla de contenido de Twilio. */
export interface ContenidoSaliente {
  accountSid: string;
  token: string;
  desde: string;
  para: string;
  contentSid: string;
  /** Valores de las variables de la plantilla: {"1": "texto", …}. */
  variables: Record<string, string>;
}

function validar(m: { accountSid: string; desde: string; para: string }) {
  if (!SID_CUENTA.test(m.accountSid))
    throw new Error('Cuenta de Twilio inválida');
  if (!NUMERO_WA.test(m.desde) || !NUMERO_WA.test(m.para)) {
    throw new Error('Número de WhatsApp inválido');
  }
}

/** Envía por la API de mensajes de Twilio. Los errores no incluyen el texto ni el número. */
async function mandar(
  accountSid: string,
  token: string,
  datos: Record<string, string>,
): Promise<string> {
  const res = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${accountSid}:${token}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams(datos).toString(),
      signal: AbortSignal.timeout(15000),
    },
  );
  if (!res.ok) throw new Error(`Twilio respondió ${res.status}`);
  const json = (await res.json()) as { sid?: string };
  return json.sid ?? '';
}

/**
 * Manda un mensaje de WhatsApp (texto y, si se pide, una foto) por la API de Twilio.
 * Devuelve el SID del mensaje.
 */
export async function enviarWhatsapp(m: MensajeSaliente): Promise<string> {
  validar(m);
  const datos: Record<string, string> = {
    From: m.desde,
    To: m.para,
    Body: m.texto,
  };
  if (m.mediaUrl) {
    if (!/^https:\/\/[^\s]+$/.test(m.mediaUrl)) {
      throw new Error('Dirección de la foto inválida');
    }
    datos.MediaUrl = m.mediaUrl;
  }
  return mandar(m.accountSid, m.token, datos);
}

/** Manda una plantilla de contenido (por ejemplo, botones de respuesta rápida). */
export async function enviarContenido(m: ContenidoSaliente): Promise<string> {
  validar(m);
  if (!SID_CONTENIDO.test(m.contentSid)) throw new Error('Plantilla inválida');
  return mandar(m.accountSid, m.token, {
    From: m.desde,
    To: m.para,
    ContentSid: m.contentSid,
    ContentVariables: JSON.stringify(m.variables),
  });
}
