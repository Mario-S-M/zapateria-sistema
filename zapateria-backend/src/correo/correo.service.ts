import { BadGatewayException, Injectable, Logger } from '@nestjs/common';

const RESEND_URL = 'https://api.resend.com/emails';

/** Envío por Resend. Sin las tres variables, el sistema no manda correos. */
@Injectable()
export class CorreoService {
  private readonly logger = new Logger(CorreoService.name);

  configurado(): boolean {
    return !!(
      process.env.RESEND_API_KEY &&
      process.env.CORREO_REMITENTE &&
      process.env.CORREO_DUENO
    );
  }

  /** "ma***@dominio.com", para decir a dónde se envió sin revelar la dirección. */
  destinoOculto(): string {
    const [usuario, dominio] = (process.env.CORREO_DUENO ?? '').split('@');
    return dominio ? `${usuario.slice(0, 2)}***@${dominio}` : '';
  }

  async alDueno(asunto: string, html: string): Promise<void> {
    let res: Response;
    try {
      res = await fetch(RESEND_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: process.env.CORREO_REMITENTE,
          to: [process.env.CORREO_DUENO],
          subject: asunto,
          html,
        }),
        signal: AbortSignal.timeout(15000),
      });
    } catch (err) {
      this.logger.error(
        `No se pudo contactar a Resend: ${(err as Error).message}`,
      );
      throw new BadGatewayException(
        'No se pudo enviar el correo. Intenta de nuevo.',
      );
    }
    if (!res.ok) {
      this.logger.error(`Resend respondió ${res.status}`);
      throw new BadGatewayException(
        'No se pudo enviar el correo. Intenta de nuevo.',
      );
    }
  }
}
