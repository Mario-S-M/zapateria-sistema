import {
  Body,
  Controller,
  ForbiddenException,
  Logger,
  Headers,
  Header,
  HttpCode,
  Post,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Publico } from '../auth/decoradores';
import { ConversacionWa } from '../entities/conversacion-wa.entity';
import { ChatsService } from './chats.service';
import { mostrarEscribiendo } from './escribiendo';
import { firmaValida, twiml } from './firma';
import { WhatsappService } from './whatsapp.service';

/** Webhook de Twilio: «When a message comes in» del sandbox o del número de WhatsApp. */
@Controller('whatsapp')
export class WhatsappController {
  private readonly logger = new Logger(WhatsappController.name);

  constructor(
    private readonly whatsapp: WhatsappService,
    private readonly chats: ChatsService,
  ) {}

  /** Dirección exacta que Twilio tiene configurada (la firma incluye la URL). */
  private urlWebhook() {
    return (
      process.env.TWILIO_WEBHOOK_URL ||
      `${(process.env.PUBLIC_URL ?? '').replace(/\/+$/, '')}/api/whatsapp/webhook`
    );
  }

  @Publico()
  @Post('webhook')
  @HttpCode(200)
  @Header('Content-Type', 'text/xml; charset=utf-8')
  async webhook(
    @Body() cuerpo: Record<string, string>,
    @Headers('x-twilio-signature') firma?: string,
  ) {
    const token = process.env.TWILIO_AUTH_TOKEN;
    if (!token) {
      throw new ServiceUnavailableException('WhatsApp no está configurado');
    }
    if (!firmaValida(token, this.urlWebhook(), cuerpo ?? {}, firma)) {
      throw new ForbiddenException('Firma inválida');
    }
    const texto =
      cuerpo?.Body?.trim() ||
      (Number(cuerpo?.NumMedia) > 0
        ? '📎 Archivo adjunto (no se muestra aquí)'
        : '');
    const desde = cuerpo?.From ?? '';

    // El mensaje queda guardado para verlo en la app; si falla, el bot contesta igual.
    let conversacion: ConversacionWa | null = null;
    if (desde.startsWith('whatsapp:') && texto) {
      try {
        conversacion = await this.chats.registrarEntrante({
          telefono: desde,
          nombre: cuerpo.ProfileName,
          miNumero: cuerpo.To,
          accountSid: cuerpo.AccountSid,
          texto,
          sid: cuerpo.MessageSid,
        });
      } catch (e) {
        this.logger.warn(`No se pudo guardar el chat: ${(e as Error).message}`);
      }
    }
    // Un operador tiene el chat: el bot no contesta.
    if (conversacion?.modo === 'operador') return twiml('');

    // «Escribiendo…» mientras se junta y se prepara la respuesta (sin esperar a que termine).
    if (
      process.env.WHATSAPP_ESCRIBIENDO !== 'false' &&
      desde.startsWith('whatsapp:')
    ) {
      void mostrarEscribiendo(cuerpo.AccountSid, token, cuerpo.MessageSid);
    }
    if (conversacion) this.chats.botEscribiendo(conversacion.id, true);

    let respuesta = '';
    let terminado = false;
    try {
      respuesta = await this.whatsapp.recibir(cuerpo?.Body ?? '', desde);
      if (respuesta && conversacion) {
        // Pudo tomarla un operador durante la espera: entonces el bot se calla.
        if ((await this.chats.modoDe(conversacion.id)) === 'operador') {
          respuesta = '';
        } else {
          await this.chats.registrarBot(conversacion.id, respuesta);
        }
        terminado = true;
      }
      return twiml(respuesta);
    } finally {
      // Si otro mensaje seguido contestará por éste, el «escribiendo…» sigue hasta que conteste.
      if (conversacion && terminado) {
        this.chats.botEscribiendo(conversacion.id, false);
      }
    }
  }
}
