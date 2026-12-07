import { Injectable, Logger } from '@nestjs/common';
import { ChatsService } from './chats.service';
import {
  enviarContenido,
  enviarWhatsapp,
  esperarSalida,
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
  /** Espera a que Twilio entregue un mensaje a WhatsApp, para que lleguen en orden. */
  esperar: (accountSid: string, token: string, sid: string) => Promise<void> = (
    a,
    t,
    s,
  ) => esperarSalida(a, t, s);

  constructor(private readonly chats: ChatsService) {}

  async enviar(d: Destino, salidas: Salida[]): Promise<void> {
    const token = process.env.TWILIO_AUTH_TOKEN;
    if (!token) return;
    // Uno tras otro y esperando a que cada uno salga hacia WhatsApp: así llegan en orden
    // (la introducción, las fotos y al final los botones).
    for (const s of salidas) {
      const hecho = await this.una(d, token, s);
      if (!hecho) continue;
      if (d.conversacionId) {
        try {
          await this.chats.registrarBot(
            d.conversacionId,
            hecho.texto,
            hecho.mediaUrl,
          );
        } catch (e) {
          this.logger.warn(
            `No se pudo guardar en el chat: ${(e as Error).message}`,
          );
        }
      }
      await this.esperar(d.accountSid, token, hecho.sid).catch(() => undefined);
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
  ): Promise<{ texto: string; mediaUrl?: string; sid: string } | null> {
    try {
      if (s.tipo === 'texto') {
        const sid = await this.enviarTexto({
          ...this.base(d, token),
          texto: s.texto,
        });
        return { texto: s.texto, sid };
      }
      if (s.tipo === 'foto') {
        try {
          const sid = await this.enviarTexto({
            ...this.base(d, token),
            texto: s.texto,
            mediaUrl: s.mediaUrl,
          });
          return { texto: s.texto, mediaUrl: s.mediaUrl, sid };
        } catch (e) {
          this.logger.warn(
            `Foto no enviada, va solo el texto: ${(e as Error).message}`,
          );
          const sid = await this.enviarTexto({
            ...this.base(d, token),
            texto: s.texto,
          });
          return { texto: s.texto, sid };
        }
      }
      const resumen = `${s.texto}\n🔘 ${s.botones.map((b) => b.titulo).join('  🔘 ')}`;
      try {
        const contentSid = await this.plantillas.botones(
          s.botones.length,
          d.accountSid,
          token,
        );
        const sid = await this.enviarBotones({
          ...this.base(d, token),
          contentSid,
          variables: variablesDeBotones(s.texto, s.botones),
        });
        return { texto: resumen, sid };
      } catch (e) {
        this.logger.warn(
          `Botones no enviados, va una lista numerada: ${(e as Error).message}`,
        );
        const numeros = s.botones.map((_, i) => i + 1);
        const lista =
          numeros.length > 1
            ? `${numeros.slice(0, -1).join(', ')} o ${numeros[numeros.length - 1]}`
            : `${numeros[0]}`;
        const texto = `${s.texto.replace('Toca una opción 👇', 'Responde con el número de la opción que te guste 👇')}\n(${lista})`;
        const sid = await this.enviarTexto({ ...this.base(d, token), texto });
        return { texto, sid };
      }
    } catch (e) {
      this.logger.warn(
        `No se pudo enviar un mensaje al cliente: ${(e as Error).message}`,
      );
      return null;
    }
  }
}
