import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:stream_channel/stream_channel.dart';
import 'package:web_socket_channel/web_socket_channel.dart';
import 'package:zapateria_flutter/models/chat_models.dart';
import 'package:zapateria_flutter/services/chats_en_vivo.dart';

/// Dobles de prueba de los chats: WebSocket y API falsos.
class SinkFalso implements WebSocketSink {
  final List<String> enviados;
  bool cerrado = false;
  SinkFalso(this.enviados);

  @override
  void add(dynamic data) => enviados.add(data as String);
  @override
  void addError(Object error, [StackTrace? stackTrace]) {}
  @override
  Future<void> addStream(Stream<dynamic> stream) async {}
  @override
  Future<void> close([int? closeCode, String? closeReason]) async => cerrado = true;
  @override
  Future<void> get done => Future.value();
}

class CanalFalso extends StreamChannelMixin<dynamic> implements WebSocketChannel {
  final controller = StreamController<dynamic>();
  final enviados = <String>[];
  late final SinkFalso _sink = SinkFalso(enviados);

  @override
  Future<void> get ready => Future.value();
  @override
  Stream<dynamic> get stream => controller.stream;
  @override
  WebSocketSink get sink => _sink;
  @override
  String? get protocol => null;
  @override
  int? get closeCode => null;
  @override
  String? get closeReason => null;

  /// Lo que manda el servidor.
  void servidor(Map<String, dynamic> m) => controller.add(jsonEncode(m));
  void listo(String operador) => servidor({'event': 'listo', 'data': {'operador': operador}});
  void chat(Map<String, dynamic> e) => servidor({'event': 'chat', 'data': e});
}

class ApiFalsa extends ChatsApi {
  List<ConversacionChat> lista;
  Map<String, List<MensajeChat>> mensajesPorChat;
  int cargasDeLista = 0;
  final leidos = <String>[];
  final enviadosPorOperador = <String>[];

  ApiFalsa({this.lista = const [], this.mensajesPorChat = const {}});

  @override
  Future<List<ConversacionChat>> listar() async {
    cargasDeLista++;
    return lista;
  }

  @override
  Future<List<MensajeChat>> mensajes(String id) async => mensajesPorChat[id] ?? [];

  @override
  Future<MensajeChat> enviar(String id, String texto) async {
    enviadosPorOperador.add(texto);
    return MensajeChat(
      id: 'op-${enviadosPorOperador.length}',
      conversacionId: id,
      autor: 'operador',
      operador: 'María',
      texto: texto,
      createdAt: DateTime(2026, 12, 6, 19, 30),
    );
  }

  @override
  Future<ConversacionChat> tomar(String id) async =>
      ConversacionChat(id: id, telefono: '+524431234567', modo: 'operador', operador: 'María', ultimoMensajeEn: DateTime(2026, 12, 6, 19, 30));

  @override
  Future<ConversacionChat> devolver(String id) async =>
      ConversacionChat(id: id, telefono: '+524431234567', modo: 'bot', ultimoMensajeEn: DateTime(2026, 12, 6, 19, 30));

  @override
  Future<void> marcarLeido(String id) async => leidos.add(id);

  final fotosPedidas = <String>[];

  @override
  Future<Uint8List> foto(String mensajeId) async {
    fotosPedidas.add(mensajeId);
    // PNG de 1x1 píxel.
    return base64Decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==');
  }
}

Map<String, dynamic> conv(String id, {String modo = 'bot', String? operador, int noLeidos = 0, String ultimo = 'Hola', String hora = '2026-12-06T19:00:00Z'}) => {
      'id': id,
      'telefono': '+524431234567',
      'nombre': 'Ana',
      'modo': modo,
      'operador': operador,
      'noLeidos': noLeidos,
      'ultimoTexto': ultimo,
      'ultimoMensajeEn': hora,
      'puedeResponder': true,
    };

Map<String, dynamic> msg(String id, String chat, String autor, String texto, {String? operador, String hora = '2026-12-06T19:00:00Z'}) => {
      'id': id,
      'conversacionId': chat,
      'autor': autor,
      'operador': operador,
      'texto': texto,
      'createdAt': hora,
    };

Future<void> pausa() => Future<void>.delayed(const Duration(milliseconds: 20));

