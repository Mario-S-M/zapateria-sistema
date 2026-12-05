import 'package:flutter/foundation.dart';
import 'package:local_auth/local_auth.dart';
import 'biometria_web.dart' if (dart.library.io) 'biometria_web_stub.dart';

/// Huella, rostro, Touch ID o PIN del equipo. La verificación la hace el propio equipo.
class Huella {
  final _auth = LocalAuthentication();

  /// En web hay que haberla activado en este navegador (Seguridad).
  Future<bool> disponible() async {
    try {
      if (kIsWeb) return BiometriaWeb.activada() && await BiometriaWeb.posible();
      return await _auth.isDeviceSupported();
    } catch (_) {
      return false;
    }
  }

  Future<bool> verificar(String motivo) async {
    try {
      if (kIsWeb) return await BiometriaWeb.verificar();
      return await _auth.authenticate(localizedReason: motivo);
    } catch (e) {
      debugPrint('Huella: $e');
      return false;
    }
  }

  /// Si este navegador puede usar Touch ID o similar.
  Future<bool> sePuedeActivarEnWeb() async {
    try {
      return kIsWeb && await BiometriaWeb.posible();
    } catch (_) {
      return false;
    }
  }

  bool get activadaEnWeb => kIsWeb && BiometriaWeb.activada();

  Future<bool> activarEnWeb() async {
    try {
      return await BiometriaWeb.activar();
    } catch (e) {
      debugPrint('Activar huella: $e');
      return false;
    }
  }

  void desactivarEnWeb() => BiometriaWeb.desactivar();
}

final huella = Huella();
