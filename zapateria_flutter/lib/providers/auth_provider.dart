import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import '../services/api_client.dart';
import '../services/auth_service.dart';
import '../services/huella.dart';

enum EstadoSesion { cargando, sinSesion, bloqueada, activa }

class AuthProvider extends ChangeNotifier {
  final _almacen = AlmacenSesion();
  EstadoSesion estado = EstadoSesion.cargando;
  DispositivoModel? dispositivo;

  AuthProvider() {
    apiClient.alPerderSesion = _olvidar;
    _restaurar();
  }

  static String get plataforma =>
      kIsWeb ? 'web' : (defaultTargetPlatform == TargetPlatform.iOS ? 'ios' : 'android');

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
    _cambiar(EstadoSesion.activa);
  }

  Future<void> iniciarSesion(String usuario, String contrasena, String nombre) async {
    final r = await authService.login(usuario, contrasena, nombre, plataforma);
    apiClient.token = r.token;
    dispositivo = r.dispositivo;
    await _almacen.guardar(r.token);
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
