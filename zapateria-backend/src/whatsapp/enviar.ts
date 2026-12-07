const SID_CUENTA = /^AC[0-9a-f]{32}$/i;
const NUMERO_WA = /^whatsapp:\+\d{8,15}$/;

export interface MensajeSaliente {
  accountSid: string;
  token: string;
  /** Nuestro número, «whatsapp:+1978…». */
  desde: string;
  /** El cliente, «whatsapp:+52…». */
  para: string;
  texto: string;
}

/**
 * Manda un mensaje de WhatsApp por la API de Twilio (lo usa el operador desde la app).
 * Devuelve el SID del mensaje. Los errores no incluyen el texto ni el número.
 */
export async function enviarWhatsapp(m: MensajeSaliente): Promise<string> {
  if (!SID_CUENTA.test(m.accountSid))
    throw new Error('Cuenta de Twilio inválida');
  if (!NUMERO_WA.test(m.desde) || !NUMERO_WA.test(m.para)) {
    throw new Error('Número de WhatsApp inválido');
  }
  const res = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${m.accountSid}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${m.accountSid}:${m.token}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        From: m.desde,
        To: m.para,
        Body: m.texto,
      }).toString(),
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!res.ok) throw new Error(`Twilio respondió ${res.status}`);
  const json = (await res.json()) as { sid?: string };
  return json.sid ?? '';
}
