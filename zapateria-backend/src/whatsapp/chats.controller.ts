import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { ExigeSesion, Sesion } from '../auth/decoradores';
import type { Dispositivo } from '../entities/dispositivo.entity';
import { ChatsService, nombreOperador } from './chats.service';

export class EnviarChatDto {
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  texto: string;
}

/** Chats de WhatsApp para el personal: siempre piden sesión, aunque el login aún no sea obligatorio. */
@ExigeSesion()
@Controller('chats')
export class ChatsController {
  constructor(private readonly chats: ChatsService) {}

  @Get()
  listar() {
    return this.chats.listar();
  }

  @Get(':id/mensajes')
  mensajes(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('antes') antes?: string,
  ) {
    const fecha = antes ? new Date(antes) : undefined;
    return this.chats.mensajesDe(
      id,
      fecha && !isNaN(fecha.getTime()) ? fecha : undefined,
    );
  }

  /** Foto privada que mandó el cliente: se baja de Twilio con las credenciales del servidor. */
  @Get('mensajes/:id/foto')
  async foto(@Param('id', ParseUUIDPipe) id: string) {
    const img = await this.chats.fotoDe(id);
    return new StreamableFile(img.bytes, {
      type: img.mime,
      disposition: 'inline',
    });
  }

  @Post(':id/enviar')
  @HttpCode(200)
  enviar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EnviarChatDto,
    @Sesion() sesion?: Dispositivo,
  ) {
    return this.chats.enviarComoOperador(id, dto.texto, nombreOperador(sesion));
  }

  @Post(':id/tomar')
  @HttpCode(200)
  tomar(
    @Param('id', ParseUUIDPipe) id: string,
    @Sesion() sesion?: Dispositivo,
  ) {
    return this.chats.tomar(id, nombreOperador(sesion));
  }

  @Post(':id/devolver')
  @HttpCode(200)
  devolver(@Param('id', ParseUUIDPipe) id: string) {
    return this.chats.devolver(id);
  }

  @Post(':id/leido')
  @HttpCode(200)
  leido(@Param('id', ParseUUIDPipe) id: string) {
    return this.chats.marcarLeido(id);
  }
}
