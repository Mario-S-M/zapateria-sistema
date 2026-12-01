import 'package:shared_preferences/shared_preferences.dart';

/// Guarda lo que se escribe en el buscador de Zapatos para que no se pierda al recargar
/// la página (web) ni al reabrir la app.
class BusquedaGuardada {
  static const _clave = 'zapatos_busqueda';

  static Future<String> leer() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_clave) ?? '';
  }

  static Future<void> guardar(String texto) async {
    final prefs = await SharedPreferences.getInstance();
    if (texto.isEmpty) {
      await prefs.remove(_clave);
    } else {
      await prefs.setString(_clave, texto);
    }
  }
}
