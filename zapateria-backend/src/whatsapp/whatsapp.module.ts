import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Inventario } from '../entities/inventario.entity';
import { Zapato } from '../entities/zapato.entity';
import { Apartado } from '../entities/apartado.entity';
import { Color } from '../entities/color.entity';
import { ConversacionWa } from '../entities/conversacion-wa.entity';
import { MensajeWa } from '../entities/mensaje-wa.entity';
import { FotoWa } from '../entities/foto-wa.entity';
import { AuthModule } from '../auth/auth.module';
import { CuponesModule } from '../cupones/cupones.module';
import { PedidoModule } from '../pedido/pedido.module';
import { ChatsController } from './chats.controller';
import { ChatsGateway } from './chats.gateway';
import { ChatsService } from './chats.service';
import { CatalogoService } from './catalogo.service';
import { SalidasService } from './salidas.service';
import { WhatsappController } from './whatsapp.controller';
import { WhatsappService } from './whatsapp.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Zapato,
      Apartado,
      Inventario,
      Color,
      ConversacionWa,
      MensajeWa,
      FotoWa,
    ]),
    AuthModule,
    PedidoModule,
    CuponesModule,
  ],
  controllers: [WhatsappController, ChatsController],
  providers: [
    WhatsappService,
    ChatsService,
    ChatsGateway,
    CatalogoService,
    SalidasService,
  ],
})
export class WhatsappModule {}
