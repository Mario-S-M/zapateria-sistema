import 'dart:js_interop';

@JS('zapateriaBiometria.posible')
external JSPromise<JSBoolean> _posible();

@JS('zapateriaBiometria.activada')
external bool _activada();

@JS('zapateriaBiometria.activar')
external JSPromise<JSBoolean> _activar();

@JS('zapateriaBiometria.verificar')
external JSPromise<JSBoolean> _verificar();

@JS('zapateriaBiometria.desactivar')
external void _desactivar();

/// Touch ID, Windows Hello o similar mediante WebAuthn (solo por HTTPS o localhost).
class BiometriaWeb {
  static Future<bool> posible() async => (await _posible().toDart).toDart;
  static bool activada() => _activada();
  static Future<bool> activar() async => (await _activar().toDart).toDart;
  static Future<bool> verificar() async => (await _verificar().toDart).toDart;
  static void desactivar() => _desactivar();
}
