import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'api_client.dart';

/// Guarda el token de este dispositivo. En el celular va cifrado en el almacén del sistema;
/// en web, en el almacenamiento del navegador (el cifrado web exige HTTPS y la red local no lo tiene).
class AlmacenSesion {
  static const _llave = 'sesion_token';
  static const _seguro = FlutterSecureStorage();

  /// Marca de equipo ya validado. No se borra al cerrar sesión.
  static const _llaveConfianza = 'equipo_confianza';

  Future<String?> leerConfianza() => _leer(_llaveConfianza);

  Future<void> guardarConfianza(String valor) => _guardar(_llaveConfianza, valor);

  Future<String?> leer() => _leer(_llave);

  Future<void> guardar(String? token) => _guardar(_llave, token);

  Future<String?> _leer(String llave) async {
    if (kIsWeb) return (await SharedPreferences.getInstance()).getString(llave);
    try {
      return await _seguro.read(key: llave);
    } catch (_) {
      // Tras restaurar el teléfono el almacén puede quedar ilegible: se pide entrar de nuevo.
      await _seguro.deleteAll();
      return null;
    }
  }

  Future<void> _guardar(String llave, String? valor) async {
    if (kIsWeb) {
      final p = await SharedPreferences.getInstance();
      valor == null ? await p.remove(llave) : await p.setString(llave, valor);
      return;
    }
    valor == null ? await _seguro.delete(key: llave) : await _seguro.write(key: llave, value: valor);
  }
}

class DispositivoModel {
  final String id;
  final String nombre;
  final String plataforma;
  final DateTime? ultimoUso;
  /// Falso: sin sesión abierta, pero entraría sin código.
  final bool activo;

  DispositivoModel.fromJson(Map<String, dynamic> j)
      : id = j['id'] as String,
        nombre = j['nombre'] as String,
        plataforma = j['plataforma'] as String? ?? '',
        activo = j['activo'] as bool? ?? true,
        ultimoUso = DateTime.tryParse(j['ultimoUso']?.toString() ?? '')?.toLocal();
}

class MovimientoModel {
  final DateTime fecha;
  final String dispositivo;
  final String resumen;
  final String recurso;
  final bool ok;
  final dynamic antes;
  final dynamic despues;
  final dynamic datos;

  MovimientoModel.fromJson(Map<String, dynamic> j)
      : fecha = DateTime.parse(j['fecha'] as String).toLocal(),
        dispositivo = j['dispositivoNombre'] as String,
        resumen = j['resumen'] as String,
        recurso = j['recurso'] as String,
        ok = j['ok'] as bool,
        antes = j['antes'],
        despues = j['despues'],
        datos = j['datos'];
}

typedef Sesion = ({String token, String? confianza, DispositivoModel dispositivo});

/// Código enviado al correo del dueño para dar de alta este equipo.
typedef Desafio = ({String id, String correo});

class AuthService {
  final Dio _dio = apiClient.dio;

  /// Devuelve la sesión, o el desafío si hay que escribir el código del correo.
  Future<({Sesion? sesion, Desafio? desafio})> login(
    String nombre,
    String contrasena,
    String equipo,
    String plataforma,
    String? confianza,
  ) async {
    final r = await _dio.post('/auth/login', data: {
      'nombre': nombre,
      'contrasena': contrasena,
      'dispositivo': equipo,
      'plataforma': plataforma,
      if (confianza != null) 'confianza': confianza,
    });
    if (r.data['requiereCodigo'] == true) {
      return (sesion: null, desafio: (id: r.data['desafio'] as String, correo: r.data['correo'] as String));
    }
    return (sesion: _sesion(r.data), desafio: null);
  }

  Future<Sesion> verificar(String desafio, String codigo) async =>
      _sesion((await _dio.post('/auth/verificar', data: {'desafio': desafio, 'codigo': codigo})).data);

  Sesion _sesion(dynamic d) => (
        token: d['token'] as String,
        confianza: d['confianza'] as String?,
        dispositivo: DispositivoModel.fromJson(d['dispositivo'] as Map<String, dynamic>),
      );

  Future<Desafio> recuperar(String cual) async {
    final r = await _dio.post('/auth/recuperar', data: {'cual': cual});
    return (id: r.data['desafio'] as String, correo: r.data['correo'] as String);
  }

  Future<void> restablecer(String desafio, String codigo, String claveNueva) =>
      _dio.post('/auth/restablecer', data: {'desafio': desafio, 'codigo': codigo, 'claveNueva': claveNueva});

  Future<void> enviarTicket(String folio, String correo) =>
      _dio.post('/correo/ticket', data: {'folio': folio, 'correo': correo});

  Future<void> enviarResumen() => _dio.post('/correo/resumen');

  Future<DispositivoModel> yo() async =>
      DispositivoModel.fromJson((await _dio.get('/auth/yo')).data as Map<String, dynamic>);

  Future<void> logout() => _dio.post('/auth/logout');

  Future<void> confirmar(String contrasena) => _dio.post('/auth/confirmar', data: {'contrasena': contrasena});

  Future<void> abrirDueno(String clave) => _dio.post('/auth/dueno', data: {'claveDueno': clave});

  Future<List<DispositivoModel>> dispositivos() async => [
        for (final j in (await _dio.get('/auth/dispositivos')).data as List)
          DispositivoModel.fromJson(j as Map<String, dynamic>),
      ];

  Future<void> revocar(String id) => _dio.delete('/auth/dispositivos/$id');

  Future<String> crearConector(String nombre) async =>
      (await _dio.post('/auth/dispositivos/conector', data: {'nombre': nombre})).data['token'] as String;

  Future<({List<MovimientoModel> items, int total})> movimientos({int pagina = 1, String? recurso}) async {
    final r = await _dio.get('/movimientos', queryParameters: {
      'pagina': pagina,
      'limite': 30,
      if (recurso != null) 'recurso': recurso,
    });
    return (
      items: [for (final j in r.data['items'] as List) MovimientoModel.fromJson(j as Map<String, dynamic>)],
      total: (r.data['total'] as num).toInt(),
    );
  }
}

final authService = AuthService();
