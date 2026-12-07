import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zapateria_flutter/models/chat_models.dart';
import 'package:zapateria_flutter/screens/chats_screen.dart';
import 'package:zapateria_flutter/services/chats_en_vivo.dart';

import 'chats_falsos.dart';

/// Deja correr lo asíncrono real (red falsa) y pinta dos cuadros: el segundo recoge los cambios del primero.
Future<void> esperar(WidgetTester t) async {
  await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 40)));
  await t.pump();
  await t.pump(const Duration(milliseconds: 50));
}

void main() {
  late List<CanalFalso> canales;
  late ApiFalsa api;
  late ChatsEnVivo vivo;

  setUp(() {
    canales = [];
    api = ApiFalsa(
      lista: [
        ConversacionChat.fromJson(conv('c1', noLeidos: 2, ultimo: 'Busco botas')),
        ConversacionChat.fromJson(conv('c2', modo: 'operador', operador: 'Pedro', ultimo: 'Gracias', hora: '2026-12-05T10:00:00Z')),
      ],
      mensajesPorChat: {
        'c1': [
          MensajeChat.fromJson(msg('m1', 'c1', 'cliente', 'Hola, busco botas')),
          MensajeChat.fromJson(msg('m2', 'c1', 'bot', '¡Hola! Soy el asistente virtual')),
          MensajeChat.fromJson(msg('m3', 'c1', 'operador', 'Te ayudo con la talla', operador: 'María')),
        ],
        'c2': [],
      },
    );
    vivo = ChatsEnVivo(
      api: api,
      crearCanal: (_) {
        final c = CanalFalso();
        canales.add(c);
        return c;
      },
      token: () => 't',
      url: () => Uri.parse('ws://prueba/chats/ws'),
      esperaBase: const Duration(milliseconds: 10),
    );
  });

  tearDown(() => vivo.dispose());

  Future<void> montar(WidgetTester t, {Size tamano = const Size(1200, 800)}) async {
    t.view.physicalSize = tamano;
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.reset);
    await t.runAsync(() async {
      await vivo.iniciar();
      await Future<void>.delayed(const Duration(milliseconds: 30));
      canales.first.listo('María');
      await Future<void>.delayed(const Duration(milliseconds: 30));
    });
    await t.pumpWidget(MaterialApp(home: ChatsScreen(vivo: vivo)));
    await t.pump();
  }

  testWidgets('lista los chats con no leídos, quién atiende y el indicador «En vivo»', (t) async {
    await montar(t);
    expect(find.text('Chats de WhatsApp'), findsOneWidget);
    expect(find.text('En vivo'), findsOneWidget);
    expect(find.byKey(const ValueKey('chat-c1')), findsOneWidget);
    expect(find.text('2'), findsOneWidget, reason: 'no leídos');
    expect(find.textContaining('👤 Pedro'), findsOneWidget, reason: 'el operador que atiende');
  });

  testWidgets('muestra «Reconectando…» cuando no hay conexión', (t) async {
    t.view.physicalSize = const Size(1200, 800);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.reset);
    await t.runAsync(() => vivo.iniciar());
    await t.pumpWidget(MaterialApp(home: ChatsScreen(vivo: vivo)));
    await t.pump();
    expect(find.text('Reconectando…'), findsOneWidget);
  });

  testWidgets('al abrir un chat se ven el cliente, el bot y el operador con su nombre', (t) async {
    await montar(t);
    await t.tap(find.byKey(const ValueKey('chat-c1')));
    await esperar(t);
    expect(find.text('Hola, busco botas'), findsOneWidget);
    expect(find.text('🤖 Bot'), findsOneWidget);
    expect(find.text('👤 María (tú)'), findsOneWidget);
    expect(find.text('Tomar chat'), findsOneWidget);
    expect(find.textContaining('Al enviar tomas el chat'), findsOneWidget);
  });

  testWidgets('se ve en vivo que el bot está escribiendo y luego su respuesta', (t) async {
    await montar(t);
    await t.tap(find.byKey(const ValueKey('chat-c1')));
    await esperar(t);
    expect(find.byKey(const ValueKey('bot-escribiendo')), findsNothing);

    await t.runAsync(() async {
      canales.first.chat({'tipo': 'bot', 'conversacionId': 'c1', 'escribiendo': true});
    });
    await esperar(t);
    expect(find.byKey(const ValueKey('bot-escribiendo')), findsOneWidget);

    await t.runAsync(() async {
      canales.first.chat({
        'tipo': 'mensaje',
        'conversacion': conv('c1', ultimo: 'Sí tenemos talla 16'),
        'mensaje': msg('m9', 'c1', 'bot', 'Sí tenemos talla 16', hora: '2026-12-06T19:05:00Z'),
      });
    });
    await esperar(t);
    expect(find.byKey(const ValueKey('bot-escribiendo')), findsNothing);
    expect(find.descendant(of: find.byType(Burbuja), matching: find.text('Sí tenemos talla 16')), findsOneWidget);
  });

  testWidgets('el operador contesta con su nombre y el chat pasa a su cargo', (t) async {
    await montar(t);
    await t.tap(find.byKey(const ValueKey('chat-c1')));
    await esperar(t);

    await t.enterText(find.byKey(const ValueKey('caja-chat')), 'Con gusto, ¿qué talla buscas?');
    await t.runAsync(() async {
      await t.tap(find.byKey(const ValueKey('enviar-chat')));
    });
    await esperar(t);
    expect(api.enviadosPorOperador, ['Con gusto, ¿qué talla buscas?']);
    expect(find.text('Con gusto, ¿qué talla buscas?'), findsOneWidget);
  });

  testWidgets('muestra las fotos: la del cliente (privada) y la de una opción del bot (pública)', (t) async {
    api.mensajesPorChat = {
      'c1': [
        MensajeChat.fromJson({...msg('f1', 'c1', 'cliente', '📷 Foto'), 'fotoPrivada': true}),
        MensajeChat.fromJson({
          ...msg('f2', 'c1', 'bot', '1️⃣ *bota minera M1*'),
          'fotoUrl': 'https://aragorn-system.com/uploads/zapatos/a.jpg',
        }),
      ],
    };
    await montar(t);
    await t.tap(find.byKey(const ValueKey('chat-c1')));
    await esperar(t);
    expect(find.byKey(const ValueKey('foto-f1')), findsOneWidget);
    expect(find.byKey(const ValueKey('foto-f2')), findsOneWidget);
    expect(api.fotosPedidas, ['f1'], reason: 'solo la privada se pide al servidor');
    expect(find.text('📷 Foto'), findsNothing, reason: 'la etiqueta vacía no se repite bajo la foto');
    expect(find.textContaining('bota minera'), findsWidgets);
  });

  testWidgets('pasadas 24 horas avisa y no deja escribir', (t) async {
    api.lista = [
      ConversacionChat.fromJson({...conv('c1'), 'puedeResponder': false}),
    ];
    await montar(t);
    await t.tap(find.byKey(const ValueKey('chat-c1')));
    await esperar(t);
    expect(find.textContaining('Pasaron más de 24 horas'), findsOneWidget);
    expect(find.byKey(const ValueKey('caja-chat')), findsNothing);
  });

  testWidgets('en pantalla angosta se abre el chat en otra página', (t) async {
    await montar(t, tamano: const Size(420, 800));
    await t.tap(find.byKey(const ValueKey('chat-c1')));
    await esperar(t);
    await t.pump(const Duration(milliseconds: 400));
    expect(find.text('Hola, busco botas'), findsOneWidget);
    expect(find.byKey(const ValueKey('caja-chat')), findsOneWidget);
  });
}
