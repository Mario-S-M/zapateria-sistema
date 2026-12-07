import { Injectable, Logger } from '@nestjs/common';
import { ChatsService } from './chats.service';
import {
  enviarContenido,
  enviarWhatsapp,
  ContenidoSaliente,
  MensajeSaliente,
} from './enviar';
import { Salida } from './opciones';
import { Plantillas, variablesDeBotones } from './plantillas';

export interface Destino {
  accountSid: string;
  /** Nuestro número, «whatsapp:+1978…». */
  desde: string;
  /** El cliente, «whatsapp:+52…». */
  para: string;
  /** Chat donde se deja constancia de lo que se mandó, si se pudo guardar. */
  conversacionId: string | null;
}

/** Manda al cliente, uno tras otro, los mensajes con fotos y botones que armó el bot. */
@Injectable()
export class SalidasService {
  private readonly logger = new Logger(SalidasService.name);
  private readonly plantillas = new Plantillas();

  /** Se pueden cambiar en pruebas. */
  enviarTexto: (m: MensajeSaliente) => Promise<string> = enviarWhatsapp;
  enviarBotones: (m: ContenidoSaliente) => Promise<string> = enviarContenido;

  constructor(private readonly chats: ChatsService) {}

  async enviar(d: Destino, salidas: Salida[]): Promise<void> {
    const token = process.env.TWILIO_AUTH_TOKEN;
    if (!token) return;
    // Uno tras otro: así llegan en orden (la introducción, las fotos y al final los botones).
    for (const s of salidas) {
      const constancia = await this.una(d, token, s);
      if (d.conversacionId && constancia) {
        try {
          await this.chats.registrarBot(
            d.conversacionId,
            constancia.texto,
            constancia.mediaUrl,
          );
        } catch (e) {
          this.logger.warn(
            `No se pudo guardar en el chat: ${(e as Error).message}`,
          );
        }
      }
    }
  }

  private base(d: Destino, token: string) {
    return { accountSid: d.accountSid, token, desde: d.desde, para: d.para };
  }

  /** Manda un mensaje; si Twilio rechaza la foto o los botones, lo manda como texto sencillo. */
  private async una(
    d: Destino,
    token: string,
    s: Salida,
  ): Promise<{ texto: string; mediaUrl?: string } | null> {
    try {
      if (s.tipo === 'texto') {
        await this.enviarTexto({ ...this.base(d, token), texto: s.texto });
        return { texto: s.texto };
      }
      if (s.tipo === 'foto') {
        try {
          await this.enviarTexto({
            ...this.base(d, token),
            texto: s.texto,
            mediaUrl: s.mediaUrl,
          });
          return { texto: s.texto, mediaUrl: s.mediaUrl };
        } catch (e) {
          this.logger.warn(
            `Foto no enviada, va solo el texto: ${(e as Error).message}`,
          );
          await this.enviarTexto({ ...this.base(d, token), texto: s.texto });
          return { texto: s.texto };
        }
      }
      const resumen = `${s.texto}\n🔘 ${s.botones.map((b) => b.titulo).join('  🔘 ')}`;
      try {
        const contentSid = await this.plantillas.botones(
          s.botones.length,
          d.accountSid,
          token,
        );
        await this.enviarBotones({
          ...this.base(d, token),
          contentSid,
          variables: variablesDeBotones(s.texto, s.botones),
        });
        return { texto: resumen };
      } catch (e) {
        this.logger.warn(
          `Botones no enviados, va una lista numerada: ${(e as Error).message}`,
        );
        const lista = s.botones.map(
          (b, i) => `${i + 1}. ${b.titulo.replace(/^\d+ · /, '')}`,
        );
        const texto = `${s.texto.replace('Toca una opción 👇', 'Responde con el número de tu opción 👇')}\n${lista.join('\n')}`;
        await this.enviarTexto({ ...this.base(d, token), texto });
        return { texto };
      }
    } catch (e) {
      this.logger.warn(
        `No se pudo enviar un mensaje al cliente: ${(e as Error).message}`,
      );
      return null;
    }
  }
}
