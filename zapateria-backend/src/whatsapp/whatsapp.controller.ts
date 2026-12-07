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
import { SalidasService } from './salidas.service';
import { Respuesta, WhatsappService } from './whatsapp.service';

/** Webhook de Twilio: «When a message comes in» del sandbox o del número de WhatsApp. */
@Controller('whatsapp')
export class WhatsappController {
  private readonly logger = new Logger(WhatsappController.name);

  constructor(
    private readonly whatsapp: WhatsappService,
    private readonly chats: ChatsService,
    private readonly salidas: SalidasService,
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
    const desde = cuerpo?.From ?? '';
    const hayFoto =
      Number(cuerpo?.NumMedia) > 0 &&
      /^image\//.test(cuerpo?.MediaContentType0 ?? '') &&
      !!cuerpo?.MediaUrl0;
    const boton = cuerpo?.ButtonPayload ?? '';
    const caption = cuerpo?.Body?.trim() ?? '';
    // Lo que se ve en el chat de la app.
    const texto =
      (boton ? cuerpo?.ButtonText?.trim() || caption : caption) ||
      (hayFoto
        ? '📷 Foto'
        : Number(cuerpo?.NumMedia) > 0
          ? '📎 Archivo adjunto (no se muestra aquí)'
          : '');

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
          mediaUrl: hayFoto ? cuerpo.MediaUrl0 : null,
          mediaTipo: hayFoto ? cuerpo.MediaContentType0 : null,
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

    let respuesta: Respuesta = '';
    let terminado = false;
    let enSegundoPlano = false;
    try {
      respuesta = boton
        ? await this.whatsapp.recibirBoton(
            boton,
            cuerpo?.ButtonText ?? caption,
            desde,
          )
        : hayFoto
          ? await this.whatsapp.recibirFoto(
              {
                url: cuerpo.MediaUrl0,
                accountSid: cuerpo.AccountSid,
                texto: caption,
              },
              desde,
            )
          : await this.whatsapp.recibir(cuerpo?.Body ?? '', desde);

      const vacia =
        typeof respuesta === 'string' ? !respuesta : !respuesta.length;
      if (!vacia) {
        // Pudo tomarla un operador durante la espera: entonces el bot se calla.
        const operador =
          conversacion &&
          (await this.chats.modoDe(conversacion.id)) === 'operador';
        if (operador) {
          respuesta = '';
        } else if (typeof respuesta === 'string') {
          if (conversacion)
            await this.chats.registrarBot(conversacion.id, respuesta);
        } else {
          // Fotos y botones no caben en una respuesta TwiML: se mandan por la API, en orden,
          // y a Twilio se le contesta de inmediato (tiene 15 s para recibir la respuesta).
          const destino = {
            accountSid: cuerpo.AccountSid,
            desde: cuerpo.To,
            para: desde,
            conversacionId: conversacion?.id ?? null,
          };
          const salidas = respuesta;
          const idChat = conversacion?.id;
          void this.salidas.enviar(destino, salidas).finally(() => {
            if (idChat) this.chats.botEscribiendo(idChat, false);
          });
          respuesta = '';
          enSegundoPlano = true;
        }
        terminado = true;
      }
      return twiml(typeof respuesta === 'string' ? respuesta : '');
    } finally {
      // Si otro mensaje seguido contestará por éste, el «escribiendo…» sigue hasta que conteste.
      // (Con fotos y botones se apaga cuando termina de mandarlos.)
      if (conversacion && terminado && !enSegundoPlano) {
        this.chats.botEscribiendo(conversacion.id, false);
      }
    }
  }
}
