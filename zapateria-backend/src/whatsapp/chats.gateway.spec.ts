import { INestApplication } from '@nestjs/common';
import { WsAdapter } from '@nestjs/platform-ws';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { AuthService } from '../auth/auth.service';
import { ChatsGateway } from './chats.gateway';
import { Subject } from 'rxjs';
import { ChatsService, EventoChat } from './chats.service';

/** Servidor real con WebSocket: comprueba el formato que usa la app. */
describe('chats en vivo (WebSocket)', () => {
  let app: INestApplication;
  let url: string;
  const chats = { eventos: new Subject<EventoChat>() };
  const auth = {
    sesionDe: jest.fn((token: string) =>
      Promise.resolve(
        token === 'bueno'
          ? { nombre: 'María · iPhone', debeCambiar: false }
          : token === 'cambiar'
            ? { nombre: 'Pedro', debeCambiar: true }
            : null,
      ),
    ),
  };

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      providers: [
        ChatsGateway,
        { provide: ChatsService, useValue: chats },
        { provide: AuthService, useValue: auth },
      ],
    }).compile();
    app = modulo.createNestApplication();
    app.useWebSocketAdapter(new WsAdapter(app));
    await app.listen(0);
    const puerto = ((app.getHttpServer() as Server).address() as AddressInfo)
      .port;
    url = `ws://127.0.0.1:${puerto}/chats/ws`;
  });

  afterAll(async () => {
    await app.close();
  });

  const texto = (m: WebSocket.RawData) => (m as Buffer).toString();

  const conectar = () =>
    new Promise<WebSocket>((ok, mal) => {
      const ws = new WebSocket(url);
      ws.once('open', () => ok(ws));
      ws.once('error', mal);
    });

  const siguiente = (ws: WebSocket) =>
    new Promise<{ event: string; data: any }>((ok) =>
      ws.once('message', (m) => ok(JSON.parse(texto(m)))),
    );

  const cierre = (ws: WebSocket) =>
    new Promise<number>((ok) => ws.once('close', (codigo) => ok(codigo)));

  it('se identifica con el token y recibe los eventos al instante', async () => {
    const ws = await conectar();
    const respuesta = siguiente(ws);
    ws.send(JSON.stringify({ event: 'auth', data: { token: 'bueno' } }));
    expect(await respuesta).toEqual({
      event: 'listo',
      data: { operador: 'María' },
    });

    const evento: EventoChat = {
      tipo: 'bot',
      conversacionId: 'c1',
      escribiendo: true,
    };
    const recibido = siguiente(ws);
    chats.eventos.next(evento);
    expect(await recibido).toEqual({ event: 'chat', data: evento });
    ws.close();
  });

  it('rechaza un token inválido', async () => {
    const ws = await conectar();
    const cerrado = cierre(ws);
    ws.send(JSON.stringify({ event: 'auth', data: { token: 'malo' } }));
    expect(await cerrado).toBe(4401);
  });

  it('rechaza una sesión que debe cambiar la contraseña', async () => {
    const ws = await conectar();
    const cerrado = cierre(ws);
    ws.send(JSON.stringify({ event: 'auth', data: { token: 'cambiar' } }));
    expect(await cerrado).toBe(4401);
  });

  it('quien no se ha identificado no recibe nada', async () => {
    const ws = await conectar();
    const mensajes: string[] = [];
    ws.on('message', (m) => mensajes.push(texto(m)));
    chats.eventos.next({
      tipo: 'bot',
      conversacionId: 'c2',
      escribiendo: false,
    });
    await new Promise((r) => setTimeout(r, 150));
    expect(mensajes).toEqual([]);
    ws.close();
  });
});
