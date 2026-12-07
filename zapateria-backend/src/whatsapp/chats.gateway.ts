import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Subscription } from 'rxjs';
import type { Server, WebSocket } from 'ws';
import { AuthService } from '../auth/auth.service';
import { ChatsService, EventoChat, nombreOperador } from './chats.service';

const LATIDO_MS = 25000;
const TIEMPO_PARA_IDENTIFICARSE_MS = 8000;

/**
 * Chats en vivo: la app abre un WebSocket, se identifica con su token en el primer mensaje
 * (así no queda en la URL ni en los registros) y recibe cada mensaje al instante.
 */
@WebSocketGateway({ path: '/chats/ws' })
export class ChatsGateway
  implements OnGatewayConnection, OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(ChatsGateway.name);
  @WebSocketServer() server!: Server;

  /** Clientes ya identificados, con el token con el que entraron. */
  private readonly sesiones = new Map<WebSocket, string>();
  private readonly vivos = new WeakSet<WebSocket>();
  private suscripcion?: Subscription;
  private latido?: NodeJS.Timeout;

  constructor(
    private readonly chats: ChatsService,
    private readonly auth: AuthService,
  ) {}

  onModuleInit() {
    this.suscripcion = this.chats.eventos.subscribe((e) => this.difundir(e));
    this.latido = setInterval(() => void this.revisarClientes(), LATIDO_MS);
    this.latido.unref();
  }

  onModuleDestroy() {
    this.suscripcion?.unsubscribe();
    if (this.latido) clearInterval(this.latido);
  }

  handleConnection(client: WebSocket) {
    this.vivos.add(client);
    client.on('pong', () => this.vivos.add(client));
    const limite = setTimeout(() => {
      if (!this.sesiones.has(client)) client.close(4401, 'Sesión requerida');
    }, TIEMPO_PARA_IDENTIFICARSE_MS);
    client.on('close', () => {
      clearTimeout(limite);
      this.sesiones.delete(client);
    });
  }

  @SubscribeMessage('auth')
  async identificar(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() datos: { token?: string },
  ) {
    const token = typeof datos?.token === 'string' ? datos.token : '';
    const sesion = token ? await this.auth.sesionDe(token) : null;
    if (!sesion || sesion.debeCambiar) {
      client.close(4401, 'Sesión requerida');
      return;
    }
    this.sesiones.set(client, token);
    return { event: 'listo', data: { operador: nombreOperador(sesion) } };
  }

  private difundir(evento: EventoChat) {
    const texto = JSON.stringify({ event: 'chat', data: evento });
    for (const cliente of this.sesiones.keys()) {
      if (cliente.readyState === 1) cliente.send(texto);
    }
  }

  /** Cierra a quien dejó de contestar o ya no tiene sesión (se revocó el equipo). */
  private async revisarClientes() {
    for (const [cliente, token] of this.sesiones) {
      if (!this.vivos.has(cliente)) {
        cliente.terminate();
        this.sesiones.delete(cliente);
        continue;
      }
      this.vivos.delete(cliente);
      try {
        cliente.ping();
        const sesion = await this.auth.sesionDe(token);
        if (!sesion || sesion.debeCambiar) {
          cliente.close(4401, 'Sesión requerida');
          this.sesiones.delete(cliente);
        }
      } catch (e) {
        this.logger.warn(`Latido de chats: ${(e as Error).message}`);
      }
    }
  }
}
