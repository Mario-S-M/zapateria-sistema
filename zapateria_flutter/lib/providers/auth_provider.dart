import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import '../services/api_client.dart';
import '../services/auth_service.dart';
import '../services/huella.dart';
import '../utils/nombre_equipo.dart';

enum EstadoSesion { cargando, sinSesion, bloqueada, cambiarClave, activa }

class AuthProvider extends ChangeNotifier {
  final _almacen = AlmacenSesion();
  EstadoSesion estado = EstadoSesion.cargando;
  DispositivoModel? dispositivo;

  /// Quién está intentando entrar (para recordar su equipo).
  String _quien = '';

  AuthProvider() {
    apiClient.alPerderSesion = _olvidar;
    _restaurar();
  }

  static String get plataforma => kIsWeb ? 'web' : (defaultTargetPlatform == TargetPlatform.iOS ? 'ios' : 'android');

  Future<void> _restaurar() async {
    final token = await _almacen.leer();
    if (token == null) {
      _cambiar(EstadoSesion.sinSesion);
      return;
    }
    apiClient.token = token;
    // Con sesión guardada, al abrir la app se pide huella.
    if (await huella.disponible()) {
      _cambiar(EstadoSesion.bloqueada);
      await desbloquear();
    } else {
      await _entrar();
    }
  }

  Future<void> desbloquear() async {
    if (await huella.verificar('Entra a la zapatería')) await _entrar();
  }

  /// Comprueba que la sesión siga vigente. Sin red se entra igual: el servidor validará cada petición.
  Future<void> _entrar() async {
    try {
      dispositivo = await authService.yo();
    } on DioException catch (e) {
      if (e.response?.statusCode == 401) return;
    }
    _cambiar(dispositivo?.debeCambiar == true ? EstadoSesion.cambiarClave : EstadoSesion.activa);
  }

  /// Devuelve el desafío si falta el código del correo; null si ya entró.
  Future<Desafio?> iniciarSesion(String nombre, String contrasena) async {
    final r = await authService.login(
      nombre,
      contrasena,
      await nombreDelEquipo(),
      plataforma,
      await _almacen.leerConfianza(_quien = nombre),
    );
    if (r.sesion != null) await _abrir(r.sesion!);
    return r.desafio;
  }

  Future<void> verificarCodigo(String desafio, String codigo) async =>
      _abrir(await authService.verificar(desafio, codigo));

  Future<void> _abrir(Sesion s) async {
    apiClient.token = s.token;
    dispositivo = s.dispositivo;
    await _almacen.guardar(s.token);
    if (s.confianza != null) await _almacen.guardarConfianza(_quien, s.confianza!);
    _cambiar(s.debeCambiar ? EstadoSesion.cambiarClave : EstadoSesion.activa);
  }

  Future<void> cambiarClave(String actual, String nueva) async {
    await authService.cambiarClave(actual, nueva);
    _cambiar(EstadoSesion.activa);
  }

  Future<void> cerrarSesion() async {
    try {
      await authService.logout();
    } catch (e) {
      debugPrint('Logout: $e');
    }
    await _olvidar();
  }

  Future<void> _olvidar() async {
    apiClient.token = null;
    dispositivo = null;
    await _almacen.guardar(null);
    _cambiar(EstadoSesion.sinSesion);
  }

  void _cambiar(EstadoSesion nuevo) {
    estado = nuevo;
    notifyListeners();
  }
}
