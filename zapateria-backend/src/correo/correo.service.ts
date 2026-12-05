import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { escapar, fechaHora, marco } from './plantillas';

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
  destinoOculto(correo = process.env.CORREO_DUENO ?? ''): string {
    const [usuario, dominio] = correo.split('@');
    return dominio ? `${usuario.slice(0, 2)}***@${dominio}` : '';
  }

  alDueno(asunto: string, html: string): Promise<void> {
    return this.enviar(process.env.CORREO_DUENO ?? '', asunto, html);
  }

  /** Aviso de seguridad: si falla, no detiene lo que se estaba haciendo. */
  async aviso(titulo: string, detalle: string): Promise<void> {
    if (!this.configurado()) return;
    try {
      await this.alDueno(
        `Aviso: ${titulo}`,
        marco(
          titulo,
          `<p>${escapar(detalle)}</p><p>${escapar(fechaHora(new Date()))}</p>`,
        ),
      );
    } catch {
      this.logger.warn(`No se envió el aviso "${titulo}"`);
    }
  }

  async enviar(para: string, asunto: string, html: string): Promise<void> {
    if (!this.configurado()) {
      throw new ServiceUnavailableException(
        'El correo no está configurado en el servidor',
      );
    }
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
          to: [para],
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
