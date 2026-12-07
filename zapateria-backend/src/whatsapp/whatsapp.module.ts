import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Inventario } from '../entities/inventario.entity';
import { Zapato } from '../entities/zapato.entity';
import { ConversacionWa } from '../entities/conversacion-wa.entity';
import { MensajeWa } from '../entities/mensaje-wa.entity';
import { AuthModule } from '../auth/auth.module';
import { ChatsController } from './chats.controller';
import { ChatsGateway } from './chats.gateway';
import { ChatsService } from './chats.service';
import { WhatsappController } from './whatsapp.controller';
import { WhatsappService } from './whatsapp.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Zapato, Inventario, ConversacionWa, MensajeWa]),
    AuthModule,
  ],
  controllers: [WhatsappController, ChatsController],
  providers: [WhatsappService, ChatsService, ChatsGateway],
})
export class WhatsappModule {}
