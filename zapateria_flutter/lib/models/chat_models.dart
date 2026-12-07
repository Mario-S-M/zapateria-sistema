/// Un cliente de WhatsApp con su estado en el chat.
class ConversacionChat {
  final String id;

  /// «+52…»
  final String telefono;
  final String? nombre;

  /// 'bot' o 'operador': quién está contestando.
  final String modo;

  /// Persona que atiende cuando [modo] es 'operador'.
  final String? operador;
  final int noLeidos;
  final String? ultimoTexto;
  final DateTime? ultimoMensajeEn;

  /// false cuando ya pasaron 24 h: WhatsApp no deja contestar con texto libre.
  final bool puedeResponder;

  const ConversacionChat({
    required this.id,
    required this.telefono,
    this.nombre,
    this.modo = 'bot',
    this.operador,
    this.noLeidos = 0,
    this.ultimoTexto,
    this.ultimoMensajeEn,
    this.puedeResponder = true,
  });

  factory ConversacionChat.fromJson(Map<String, dynamic> j) => ConversacionChat(
        id: j['id'] as String,
        telefono: (j['telefono'] ?? '') as String,
        nombre: j['nombre'] as String?,
        modo: (j['modo'] ?? 'bot') as String,
        operador: j['operador'] as String?,
        noLeidos: (j['noLeidos'] ?? 0) as int,
        ultimoTexto: j['ultimoTexto'] as String?,
        ultimoMensajeEn: _fecha(j['ultimoMensajeEn']),
        puedeResponder: (j['puedeResponder'] ?? true) as bool,
      );

  bool get conOperador => modo == 'operador';

  /// Nombre del perfil de WhatsApp o, si no lo trae, el número.
  String get titulo => (nombre?.trim().isNotEmpty ?? false) ? nombre!.trim() : telefonoLegible(telefono);
}

/// Un mensaje del chat: del cliente, del bot o de un operador.
class MensajeChat {
  final String id;
  final String conversacionId;

  /// 'cliente', 'bot' u 'operador'.
  final String autor;

  /// Nombre de la persona cuando [autor] es 'operador'.
  final String? operador;
  final String texto;
  final DateTime createdAt;

  /// Dirección pública de la foto (un calzado del catálogo), si trae.
  final String? fotoUrl;

  /// true si trae una foto privada del cliente: se pide aparte al servidor.
  final bool fotoPrivada;

  const MensajeChat({
    required this.id,
    required this.conversacionId,
    required this.autor,
    this.operador,
    required this.texto,
    required this.createdAt,
    this.fotoUrl,
    this.fotoPrivada = false,
  });

  factory MensajeChat.fromJson(Map<String, dynamic> j) => MensajeChat(
        id: j['id'] as String,
        conversacionId: j['conversacionId'] as String,
        autor: j['autor'] as String,
        operador: j['operador'] as String?,
        texto: (j['texto'] ?? '') as String,
        createdAt: _fecha(j['createdAt']) ?? DateTime.now(),
        fotoUrl: j['fotoUrl'] as String?,
        fotoPrivada: (j['fotoPrivada'] ?? false) as bool,
      );

  bool get conFoto => fotoUrl != null || fotoPrivada;

  bool get esCliente => autor == 'cliente';
  bool get esBot => autor == 'bot';
  bool get esOperador => autor == 'operador';
}

DateTime? _fecha(Object? v) => v is String ? DateTime.tryParse(v)?.toLocal() : null;

/// «+524431234567» → «+52 443 123 4567». Otros formatos se dejan como vienen.
String telefonoLegible(String telefono) {
  final m = RegExp(r'^\+52(\d{3})(\d{3})(\d{4})$').firstMatch(telefono);
  if (m != null) return '+52 ${m[1]} ${m[2]} ${m[3]}';
  final us = RegExp(r'^\+1(\d{3})(\d{3})(\d{4})$').firstMatch(telefono);
  if (us != null) return '+1 ${us[1]} ${us[2]} ${us[3]}';
  return telefono;
}

/// Hora si es de hoy; si no, día y mes («06/12»).
String horaCorta(DateTime? f, {DateTime? ahora}) {
  if (f == null) return '';
  final hoy = ahora ?? DateTime.now();
  String dos(int n) => n.toString().padLeft(2, '0');
  final mismoDia = f.year == hoy.year && f.month == hoy.month && f.day == hoy.day;
  return mismoDia ? '${dos(f.hour)}:${dos(f.minute)}' : '${dos(f.day)}/${dos(f.month)}';
}
