import { IsNull, Not, Repository } from 'typeorm';
import { ConversacionWa } from '../entities/conversacion-wa.entity';

export interface CredencialesWa {
  accountSid: string;
  token: string;
  desde: string;
}

/**
 * Credenciales de Twilio para mandar mensajes por iniciativa propia (avisos, cupones): el token
 * sale del entorno; la cuenta y el número, del entorno o del último chat (Twilio los manda en
 * cada mensaje). Null si falta algo.
 */
export async function credencialesWa(
  conversaciones: Repository<ConversacionWa>,
): Promise<CredencialesWa | null> {
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!token) return null;
  let accountSid = process.env.TWILIO_ACCOUNT_SID;
  let desde = process.env.TWILIO_WHATSAPP_FROM;
  if (!accountSid || !desde) {
    const c = await conversaciones.findOne({
      where: { accountSid: Not(IsNull()), miNumero: Not(IsNull()) },
      order: { ultimoEntranteEn: 'DESC' },
    });
    accountSid = accountSid ?? c?.accountSid ?? undefined;
    desde = desde ?? c?.miNumero ?? undefined;
  }
  return accountSid && desde ? { accountSid, token, desde } : null;
}
