import 'package:device_info_plus/device_info_plus.dart';
import 'package:flutter/foundation.dart';

/// Cómo se llama este equipo, para el historial. Se detecta solo.
Future<String> nombreDelEquipo() async {
  try {
    final info = DeviceInfoPlugin();
    if (kIsWeb) {
      final w = await info.webBrowserInfo;
      final navegador = w.browserName.name;
      return recortar('${navegador[0].toUpperCase()}${navegador.substring(1)} en ${sistemaWeb(w.userAgent ?? '')}');
    }
    if (defaultTargetPlatform == TargetPlatform.android) {
      final a = await info.androidInfo;
      return recortar('${a.brand} ${a.model}');
    }
    if (defaultTargetPlatform == TargetPlatform.iOS) return recortar((await info.iosInfo).model);
  } catch (e) {
    debugPrint('Nombre del equipo: $e');
  }
  return kIsWeb ? 'Navegador' : 'Celular';
}

String sistemaWeb(String agente) {
  for (final (marca, nombre) in const [
    ('Android', 'Android'),
    ('iPhone', 'iPhone'),
    ('iPad', 'iPad'),
    ('Windows', 'Windows'),
    ('Mac OS', 'Mac'),
    ('Linux', 'Linux'),
  ]) {
    if (agente.contains(marca)) return nombre;
  }
  return 'computadora';
}

String recortar(String s) => s.length > 60 ? s.substring(0, 60) : s;
