import { createHmac, timingSafeEqual } from 'node:crypto';

/** Firma que Twilio manda en X-Twilio-Signature: HMAC-SHA1 de la URL + los parámetros ordenados. */
export function firmaTwilio(
  token: string,
  url: string,
  params: Record<string, string>,
): string {
  const datos =
    url +
    Object.keys(params)
      .sort()
      .map((k) => k + params[k])
      .join('');
  return createHmac('sha1', token).update(datos).digest('base64');
}

export function firmaValida(
  token: string,
  url: string,
  params: Record<string, string>,
  recibida: string | undefined,
): boolean {
  if (!recibida) return false;
  const esperada = Buffer.from(firmaTwilio(token, url, params));
  const real = Buffer.from(recibida);
  return esperada.length === real.length && timingSafeEqual(esperada, real);
}

/**
 * Respuesta en TwiML: Twilio la manda de vuelta al cliente por WhatsApp.
 * Con texto vacío no se manda nada (otro mensaje del mismo cliente contestará).
 */
export function twiml(texto: string): string {
  if (!texto) {
    return '<?xml version="1.0" encoding="UTF-8"?><Response></Response>';
  }
  const seguro = texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${seguro}</Message></Response>`;
}
