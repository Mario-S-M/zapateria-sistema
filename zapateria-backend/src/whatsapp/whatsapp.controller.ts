import {
  Body,
  Controller,
  ForbiddenException,
  Headers,
  Header,
  HttpCode,
  Post,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Publico } from '../auth/decoradores';
import { firmaValida, twiml } from './firma';
import { WhatsappService } from './whatsapp.service';

/** Webhook de Twilio: «When a message comes in» del sandbox o del número de WhatsApp. */
@Controller('whatsapp')
export class WhatsappController {
  constructor(private readonly whatsapp: WhatsappService) {}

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
    return twiml(
      await this.whatsapp.responder(cuerpo?.Body ?? '', cuerpo?.From ?? ''),
    );
  }
}
