import 'dart:async';
import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:web_socket_channel/web_socket_channel.dart';
import 'package:zapateria_flutter/models/chat_models.dart';
import 'package:zapateria_flutter/services/api_client.dart';

/// Llamadas HTTP de los chats. Se separa para poder probar sin red.
class ChatsApi {
  Future<List<ConversacionChat>> listar() async {
    final r = await apiClient.dio.get('/chats');
    return (r.data as List).map((e) => ConversacionChat.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<List<MensajeChat>> mensajes(String id) async {
    final r = await apiClient.dio.get('/chats/$id/mensajes');
    return (r.data as List).map((e) => MensajeChat.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<MensajeChat> enviar(String id, String texto) async {
    final r = await apiClient.dio.post('/chats/$id/enviar', data: {'texto': texto});
    return MensajeChat.fromJson(r.data as Map<String, dynamic>);
  }

  Future<ConversacionChat> tomar(String id) async =>
      ConversacionChat.fromJson((await apiClient.dio.post('/chats/$id/tomar')).data as Map<String, dynamic>);

  Future<ConversacionChat> devolver(String id) async =>
      ConversacionChat.fromJson((await apiClient.dio.post('/chats/$id/devolver')).data as Map<String, dynamic>);

  Future<void> marcarLeido(String id) async {
    await apiClient.dio.post('/chats/$id/leido');
  }

  /// Foto privada que mandó el cliente (el servidor la baja de Twilio con sus credenciales).
  Future<Uint8List> foto(String mensajeId) async {
    final r = await apiClient.dio.get<List<int>>(
      '/chats/mensajes/$mensajeId/foto',
      options: Options(responseType: ResponseType.bytes),
    );
    return Uint8List.fromList(r.data ?? const []);
  }
}

/// Dirección del WebSocket de los chats según donde corre la app.
Uri urlChatsWs() {
  if (kIsWeb) {
    final u = Uri.base;
    return Uri.parse('${u.scheme == 'https' ? 'wss' : 'ws'}://${u.authority}$baseUrl/chats/ws');
  }
  final b = Uri.parse(baseUrl);
  final ruta = b.path.endsWith('/') ? b.path.substring(0, b.path.length - 1) : b.path;
  return Uri.parse('${b.scheme == 'https' ? 'wss' : 'ws'}://${b.authority}$ruta/chats/ws');
}

typedef CrearCanal = WebSocketChannel Function(Uri uri);

/// Chats de WhatsApp en tiempo real: lista, mensajes, quién atiende y «el bot está escribiendo…».
/// Mantiene un WebSocket abierto y se reconecta solo; al reconectar vuelve a cargar lo que se
/// pudo perder mientras no había conexión.
class ChatsEnVivo extends ChangeNotifier {
  final ChatsApi _api;
  final CrearCanal _crearCanal;
  final String? Function() _token;
  final Uri Function() _url;
  final Duration _esperaBase;

  ChatsEnVivo({
    ChatsApi? api,
    CrearCanal? crearCanal,
    String? Function()? token,
    Uri Function()? url,
    Duration esperaBase = const Duration(seconds: 1),
  })  : _api = api ?? ChatsApi(),
        _crearCanal = crearCanal ?? WebSocketChannel.connect,
        _token = token ?? (() => apiClient.token),
        _url = url ?? urlChatsWs,
        _esperaBase = esperaBase;

  List<ConversacionChat> conversaciones = [];
  bool cargando = true;
  String? error;

  /// true mientras el WebSocket está abierto y la sesión fue aceptada.
  bool conectado = false;

  /// Nombre de la persona de esta sesión (lo manda el servidor).
  String? operador;

  final Map<String, List<MensajeChat>> _mensajes = {};
  final Set<String> _botEscribiendo = {};
  final Map<String, Timer> _vencimientos = {};
  WebSocketChannel? _canal;
  StreamSubscription<dynamic>? _suscripcion;
  Timer? _reintento;
  int _intentos = 0;
  bool _cerrado = false;

  final Map<String, Future<Uint8List>> _fotos = {};

  /// Foto privada de un mensaje; se guarda para no pedirla otra vez al volver a pintar.
  Future<Uint8List> fotoDe(String mensajeId) => _fotos.putIfAbsent(mensajeId, () {
        final f = _api.foto(mensajeId);
        f.catchError((_) {
          _fotos.remove(mensajeId); // si falló, se vuelve a intentar la próxima vez
          return Uint8List(0);
        });
        return f;
      });

  List<MensajeChat> mensajesDe(String id) => _mensajes[id] ?? const [];
  bool botEscribiendo(String id) => _botEscribiendo.contains(id);

  ConversacionChat? conversacion(String id) {
    for (final c in conversaciones) {
      if (c.id == id) return c;
    }
    return null;
  }

  int get totalNoLeidos => conversaciones.fold(0, (s, c) => s + c.noLeidos);

  Future<void> iniciar() async {
    _conectar();
    await _cargarLista();
  }

  Future<void> _cargarLista() async {
    try {
      conversaciones = _ordenadas(await _api.listar());
      error = null;
    } catch (e) {
      error = 'No se pudieron cargar los chats';
    }
    cargando = false;
    _avisar();
  }

  /// Abre una conversación: trae sus mensajes y la marca como leída.
  Future<void> abrir(String id) async {
    await _cargarMensajes(id);
    await marcarLeido(id);
  }

  Future<void> _cargarMensajes(String id) async {
    try {
      _mensajes[id] = await _api.mensajes(id);
      _avisar();
    } catch (_) {
      // La pantalla sigue con lo que ya tenía; el WebSocket trae lo nuevo.
    }
  }

  Future<void> marcarLeido(String id) async {
    final c = conversacion(id);
    if (c == null || c.noLeidos == 0) return;
    try {
      await _api.marcarLeido(id);
    } catch (_) {}
  }

  /// El operador contesta; el chat pasa a su nombre y el bot se calla.
  Future<void> enviar(String id, String texto) async {
    final m = await _api.enviar(id, texto);
    _agregarMensaje(m);
    _avisar();
  }

  Future<void> tomar(String id) async => _actualizarConversacion(await _api.tomar(id));

  Future<void> devolver(String id) async => _actualizarConversacion(await _api.devolver(id));

  // ── WebSocket ──────────────────────────────────────────────────────────

  Future<void> _conectar() async {
    if (_cerrado) return;
    try {
      final canal = _crearCanal(_url());
      _canal = canal;
      await canal.ready;
      if (_cerrado) {
        await canal.sink.close();
        return;
      }
      // El token va en el primer mensaje, no en la dirección, para que no quede en los registros.
      canal.sink.add(jsonEncode({
        'event': 'auth',
        'data': {'token': _token()},
      }));
      _suscripcion = canal.stream.listen(_alRecibir, onDone: _alCaer, onError: (_) => _alCaer());
    } catch (_) {
      _alCaer();
    }
  }

  void _alRecibir(dynamic crudo) {
    if (crudo is! String) return;
    final Map<String, dynamic> j;
    try {
      j = jsonDecode(crudo) as Map<String, dynamic>;
    } catch (_) {
      return;
    }
    switch (j['event']) {
      case 'listo':
        conectado = true;
        _intentos = 0;
        operador = (j['data'] as Map<String, dynamic>?)?['operador'] as String?;
        // Pudo perderse algo mientras no había conexión.
        unawaited(_cargarLista());
        for (final id in _mensajes.keys.toList()) {
          unawaited(_cargarMensajes(id));
        }
        _avisar();
      case 'chat':
        _aplicarEvento(j['data'] as Map<String, dynamic>);
    }
  }

  void _aplicarEvento(Map<String, dynamic> e) {
    switch (e['tipo']) {
      case 'mensaje':
        final c = ConversacionChat.fromJson(e['conversacion'] as Map<String, dynamic>);
        final m = MensajeChat.fromJson(e['mensaje'] as Map<String, dynamic>);
        _actualizarConversacion(c, avisar: false);
        _agregarMensaje(m);
        // Si contestó el bot, ya no está «escribiendo».
        if (m.esBot) _quitarEscribiendo(c.id);
        _avisar();
      case 'conversacion':
        _actualizarConversacion(ConversacionChat.fromJson(e['conversacion'] as Map<String, dynamic>));
      case 'bot':
        final id = e['conversacionId'] as String;
        if (e['escribiendo'] == true) {
          _botEscribiendo.add(id);
          // Por si nunca llega el aviso de que terminó.
          _vencimientos[id]?.cancel();
          _vencimientos[id] = Timer(const Duration(seconds: 25), () {
            _quitarEscribiendo(id);
            _avisar();
          });
        } else {
          _quitarEscribiendo(id);
        }
        _avisar();
    }
  }

  void _quitarEscribiendo(String id) {
    _botEscribiendo.remove(id);
    _vencimientos.remove(id)?.cancel();
  }

  void _actualizarConversacion(ConversacionChat c, {bool avisar = true}) {
    final i = conversaciones.indexWhere((x) => x.id == c.id);
    final lista = [...conversaciones];
    if (i >= 0) {
      lista[i] = c;
    } else {
      lista.add(c);
    }
    conversaciones = _ordenadas(lista);
    if (avisar) _avisar();
  }

  /// Los chats con actividad más reciente primero.
  List<ConversacionChat> _ordenadas(List<ConversacionChat> lista) {
    final copia = [...lista];
    copia.sort((a, b) => (b.ultimoMensajeEn ?? DateTime(2000)).compareTo(a.ultimoMensajeEn ?? DateTime(2000)));
    return copia;
  }

  void _agregarMensaje(MensajeChat m) {
    final lista = _mensajes[m.conversacionId];
    if (lista == null) return; // aún no se abre ese chat: se trae completo al abrirlo
    if (lista.any((x) => x.id == m.id)) return;
    _mensajes[m.conversacionId] = [...lista, m];
  }

  void _alCaer() {
    final eraConectado = conectado;
    conectado = false;
    _suscripcion?.cancel();
    _suscripcion = null;
    final canal = _canal;
    _canal = null;
    try {
      canal?.sink.close();
    } catch (_) {}
    if (eraConectado) _avisar();
    if (_cerrado || _reintento != null) return;
    final espera = _esperaBase * (1 << (_intentos < 4 ? _intentos : 4));
    _intentos++;
    _reintento = Timer(espera, () {
      _reintento = null;
      _conectar();
    });
  }

  void _avisar() {
    if (!_cerrado) notifyListeners();
  }

  @override
  void dispose() {
    _cerrado = true;
    _reintento?.cancel();
    for (final t in _vencimientos.values) {
      t.cancel();
    }
    _suscripcion?.cancel();
    try {
      _canal?.sink.close();
    } catch (_) {}
    super.dispose();
  }
}
