import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Inventario } from '../entities/inventario.entity';
import { Zapato } from '../entities/zapato.entity';
import { WhatsappController } from './whatsapp.controller';
import { WhatsappService } from './whatsapp.service';

@Module({
  imports: [TypeOrmModule.forFeature([Zapato, Inventario])],
  controllers: [WhatsappController],
  providers: [WhatsappService],
})
export class WhatsappModule {}
