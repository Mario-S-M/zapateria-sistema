import 'esc_pos.dart';

/// Bytes ESC/POS de la etiqueta de un calzado: producto · modelo y su código de barras.
///
/// Se imprime igual que el ticket de venta: texto nativo de la impresora y el mismo código de
/// barras nativo (Code 128, módulo 2, altura 100, con el número debajo). Sin precio.
class EtiquetaBytes {
  EtiquetaBytes._();

  /// Máximo de caracteres de la línea del producto; más largo se corta para que no salte de renglón.
  static const int maxColumnas = 40;

  /// Texto de la línea del producto: "KAREMBOO  mod. 090".
  static String lineaProducto(String nombre, String modelo) {
    final sufijo = modelo.trim().isNotEmpty ? '  mod. ${modelo.trim()}' : '';
    var titulo = nombre.trim().toUpperCase();
    final cabe = maxColumnas - sufijo.length;
    if (titulo.length > cabe) titulo = titulo.substring(0, cabe < 1 ? 1 : cabe).trimRight();
    return '$titulo$sufijo';
  }

  /// [copias] etiquetas seguidas; cada una termina con avance y corte, como el ticket.
  static List<int> build({
    required String nombre,
    required String modelo,
    required String codigo,
    int copias = 1,
  }) {
    final buf = <int>[...EscPos.init80()];
    final n = copias < 1 ? 1 : copias;
    for (var i = 0; i < n; i++) {
      buf.addAll(EscPos.setAlign(EscPos.alignCenter));
      buf.addAll(EscPos.setBold(true));
      buf.addAll(EscPos.textLine(lineaProducto(nombre, modelo)));
      buf.addAll(EscPos.setBold(false));
      buf.addAll(EscPos.barcode(codigo));
      buf.addAll(EscPos.feed(4));
      buf.addAll(EscPos.cut());
    }
    return buf;
  }
}
