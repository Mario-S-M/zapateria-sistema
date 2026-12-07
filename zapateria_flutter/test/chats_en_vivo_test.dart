import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:zapateria_flutter/models/chat_models.dart';
import 'package:zapateria_flutter/services/chats_en_vivo.dart';

import 'chats_falsos.dart';

void main() {
  late List<CanalFalso> canales;
  late ApiFalsa api;
  late ChatsEnVivo vivo;

  setUp(() {
    canales = [];
    api = ApiFalsa(lista: [ConversacionChat.fromJson(conv('c1'))]);
    vivo = ChatsEnVivo(
      api: api,
      crearCanal: (_) {
        final c = CanalFalso();
        canales.add(c);
        return c;
      },
      token: () => 'token-secreto',
      url: () => Uri.parse('ws://prueba/chats/ws'),
      esperaBase: const Duration(milliseconds: 10),
    );
  });

  tearDown(() => vivo.dispose());

  test('se identifica con el token en el primer mensaje y queda «en vivo»', () async {
    await vivo.iniciar();
    await pausa();
    expect(jsonDecode(canales.first.enviados.first), {
      'event': 'auth',
      'data': {'token': 'token-secreto'},
    });
    expect(vivo.conectado, isFalse);
    canales.first.listo('María');
    await pausa();
    expect(vivo.conectado, isTrue);
    expect(vivo.operador, 'María');
    expect(vivo.conversaciones.single.titulo, 'Ana');
  });

  test('un mensaje nuevo sube el chat, cuenta no leídos y aparece en el chat abierto', () async {
    api.lista = [ConversacionChat.fromJson(conv('c1')), ConversacionChat.fromJson(conv('c2', hora: '2026-12-06T20:00:00Z'))];
    api.mensajesPorChat = {'c1': [MensajeChat.fromJson(msg('m1', 'c1', 'cliente', 'Hola'))]};
    await vivo.iniciar();
    canales.first.listo('María');
    await pausa();
    expect(vivo.conversaciones.map((c) => c.id), ['c2', 'c1']);

    await vivo.abrir('c1');
    expect(vivo.mensajesDe('c1').length, 1);

    canales.first.chat({
      'tipo': 'mensaje',
      'conversacion': conv('c1', noLeidos: 1, ultimo: 'Busco botas', hora: '2026-12-06T21:00:00Z'),
      'mensaje': msg('m2', 'c1', 'cliente', 'Busco botas', hora: '2026-12-06T21:00:00Z'),
    });
    await pausa();
    expect(vivo.conversaciones.first.id, 'c1');
    expect(vivo.conversaciones.first.noLeidos, 1);
    expect(vivo.totalNoLeidos, 1);
    expect(vivo.mensajesDe('c1').map((m) => m.texto), ['Hola', 'Busco botas']);

    // El mismo mensaje dos veces no se duplica.
    canales.first.chat({
      'tipo': 'mensaje',
      'conversacion': conv('c1', ultimo: 'Busco botas', hora: '2026-12-06T21:00:00Z'),
      'mensaje': msg('m2', 'c1', 'cliente', 'Busco botas', hora: '2026-12-06T21:00:00Z'),
    });
    await pausa();
    expect(vivo.mensajesDe('c1').length, 2);
  });

  test('«el bot está escribiendo…» aparece y se apaga al contestar', () async {
    api.mensajesPorChat = {'c1': []};
    await vivo.iniciar();
    canales.first.listo('María');
    await vivo.abrir('c1');
    canales.first.chat({'tipo': 'bot', 'conversacionId': 'c1', 'escribiendo': true});
    await pausa();
    expect(vivo.botEscribiendo('c1'), isTrue);

    canales.first.chat({
      'tipo': 'mensaje',
      'conversacion': conv('c1', ultimo: '¡Hola!'),
      'mensaje': msg('m3', 'c1', 'bot', '¡Hola! Soy el asistente'),
    });
    await pausa();
    expect(vivo.botEscribiendo('c1'), isFalse);
    expect(vivo.mensajesDe('c1').single.esBot, isTrue);
  });

  test('el operador contesta y el mensaje queda a su nombre; puede tomar y devolver el chat', () async {
    await vivo.iniciar();
    canales.first.listo('María');
    await vivo.abrir('c1');
    await vivo.enviar('c1', 'Con gusto te ayudo');
    expect(api.enviadosPorOperador, ['Con gusto te ayudo']);
    final m = vivo.mensajesDe('c1').single;
    expect(m.esOperador, isTrue);
    expect(m.operador, 'María');

    await vivo.tomar('c1');
    expect(vivo.conversacion('c1')!.conOperador, isTrue);
    expect(vivo.conversacion('c1')!.operador, 'María');
    await vivo.devolver('c1');
    expect(vivo.conversacion('c1')!.conOperador, isFalse);
  });

  test('al abrir un chat con no leídos lo marca como leído', () async {
    api.lista = [ConversacionChat.fromJson(conv('c1', noLeidos: 3))];
    await vivo.iniciar();
    await vivo.abrir('c1');
    expect(api.leidos, ['c1']);
  });

  test('si se cae la conexión se reconecta sola y vuelve a cargar los chats', () async {
    await vivo.iniciar();
    canales.first.listo('María');
    await pausa();
    expect(vivo.conectado, isTrue);
    final cargasAntes = api.cargasDeLista;

    await canales.first.controller.close(); // el servidor corta
    await pausa();
    expect(vivo.conectado, isFalse);

    await Future<void>.delayed(const Duration(milliseconds: 80));
    expect(canales.length, 2, reason: 'debe abrir una conexión nueva');
    canales.last.listo('María');
    await pausa();
    expect(vivo.conectado, isTrue);
    expect(api.cargasDeLista, greaterThan(cargasAntes));
  });

  test('datos del cliente: nombre o número legible, y direcciones del WebSocket', () {
    expect(ConversacionChat.fromJson(conv('c1')).titulo, 'Ana');
    expect(const ConversacionChat(id: 'x', telefono: '+524431234567').titulo, '+52 443 123 4567');
    expect(telefonoLegible('+19787881580'), '+1 978 788 1580');
    expect(horaCorta(DateTime(2026, 12, 6, 9, 5), ahora: DateTime(2026, 12, 6, 20)), '09:05');
    expect(horaCorta(DateTime(2026, 12, 5, 9, 5), ahora: DateTime(2026, 12, 6, 20)), '05/12');
    expect(urlChatsWs().toString(), endsWith('/chats/ws'));
    expect(urlChatsWs().scheme, anyOf('ws', 'wss'));
  });
}
