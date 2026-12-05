import 'package:flutter/foundation.dart';
import 'package:local_auth/local_auth.dart';

/// Huella, rostro o PIN del teléfono. La verificación la hace el propio teléfono.
class Huella {
  final _auth = LocalAuthentication();

  Future<bool> disponible() async {
    if (kIsWeb) return false;
    try {
      return await _auth.isDeviceSupported();
    } catch (_) {
      return false;
    }
  }

  Future<bool> verificar(String motivo) async {
    try {
      return await _auth.authenticate(localizedReason: motivo);
    } catch (e) {
      debugPrint('Huella: $e');
      return false;
    }
  }
}

final huella = Huella();
