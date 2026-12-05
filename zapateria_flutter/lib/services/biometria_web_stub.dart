/// Fuera del navegador la huella la maneja `local_auth`.
class BiometriaWeb {
  static Future<bool> posible() async => false;
  static bool activada() => false;
  static Future<bool> activar() async => false;
  static Future<bool> verificar() async => false;
  static void desactivar() {}
}
