import 'package:flutter/foundation.dart';

/// Un calzado que se debe mostrar en la lista de Zapatos (por ejemplo, el que se acaba de escanear).
class SolicitudZapato {
  final String codigoBarras;
  final double? talla;
  const SolicitudZapato({required this.codigoBarras, this.talla});
}

/// Permite que una pantalla (el escáner) lleve al usuario a otra (Zapatos) con algo ya buscado.
///
/// El escáner llama a [irAZapato]; la barra de navegación ve el cambio de [version] y cambia a
/// la pestaña de Zapatos; la pantalla de Zapatos toma la solicitud con [consumir] y filtra.
class NavegacionProvider with ChangeNotifier {
  SolicitudZapato? _pendiente;
  int _version = 0;

  SolicitudZapato? get pendiente => _pendiente;

  /// Sube cada vez que se pide ir a un calzado; sirve para detectar la petición una sola vez.
  int get version => _version;

  void irAZapato({required String codigoBarras, double? talla}) {
    _pendiente = SolicitudZapato(codigoBarras: codigoBarras, talla: talla);
    _version++;
    notifyListeners();
  }

  /// Entrega la solicitud pendiente y la borra, para atenderla una sola vez.
  SolicitudZapato? consumir() {
    final p = _pendiente;
    _pendiente = null;
    return p;
  }
}
