import { Logger } from '@nestjs/common';

const URL_ESCRIBIENDO =
  'https://messaging.twilio.com/v3/Indicators/Typing.json';
const logger = new Logger('WhatsappEscribiendo');

const SID_CUENTA = /^AC[0-9a-f]{32}$/i;
const SID_MENSAJE = /^(SM|MM)[0-9a-f]{32}$/i;

/**
 * Muestra «escribiendo…» en el WhatsApp del cliente (y marca su mensaje como leído) mientras
 * el bot prepara la respuesta. Twilio lo quita al entregar la respuesta o a los 25 segundos.
 * Es una función beta de Twilio: si falla, solo se avisa en el registro y el bot sigue igual.
 * Nunca lanza errores ni guarda el contenido de los mensajes.
 */
export async function mostrarEscribiendo(
  idCuenta: string | undefined,
  token: string | undefined,
  idMensaje: string | undefined,
): Promise<void> {
  if (!token || !idCuenta || !idMensaje) return;
  if (!SID_CUENTA.test(idCuenta) || !SID_MENSAJE.test(idMensaje)) return;
  try {
    const res = await fetch(URL_ESCRIBIENDO, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${idCuenta}:${token}`).toString('base64')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ channel: 'WHATSAPP', messageId: idMensaje }),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      logger.warn(`Twilio no mostró «escribiendo…» (HTTP ${res.status})`);
    }
  } catch (e) {
    logger.warn(`«Escribiendo…» no disponible: ${(e as Error).message}`);
  }
}
