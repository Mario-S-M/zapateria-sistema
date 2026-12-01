import 'package:zapateria_flutter/models/models.dart';

/// Lógica de la hoja "Agregar al carrito": qué colores y tallas se pueden elegir y qué se
/// eligió. Sin orden obligatorio: tocar un color atenúa las tallas sin stock, y tocar una
/// talla atenúa los colores que no la tienen. Si queda un solo color posible, se elige solo.
class SeleccionAgregar {
  /// Tope de pares por talla cuando el producto no tiene inventario registrado.
  static const int topeSinInventario = 10;

  final List<InventarioItemModel> inventario;
  final List<String> colorIds;

  String? colorId;
  final Map<double, int> cantidades = {};

  SeleccionAgregar({required this.inventario, required this.colorIds});

  /// Sin registros de inventario no hay control de stock: todo se puede elegir.
  bool get sinInventario => inventario.isEmpty;

  int stock(String? color, double talla) {
    if (color == null) return 0;
    var total = 0;
    for (final i in inventario) {
      if (i.colorId == color && i.talla == talla) total += i.cantidad;
    }
    return total;
  }

  /// Pares de [talla] sumando todos los colores.
  int stockTalla(double talla) {
    var total = 0;
    for (final i in inventario) {
      if (i.talla == talla) total += i.cantidad;
    }
    return total;
  }

  /// Pares de un color en todas sus tallas.
  int stockColor(String color) {
    var total = 0;
    for (final i in inventario) {
      if (i.colorId == color) total += i.cantidad;
    }
    return total;
  }

  int stockMaximo(double talla) {
    if (sinInventario) return topeSinInventario;
    return colorId == null ? stockTalla(talla) : stock(colorId, talla);
  }

  /// ¿Se puede elegir esta talla? Con color elegido, si tiene stock en ese color; sin color,
  /// si algún color la tiene.
  bool tallaHabilitada(double talla) {
    if (sinInventario) return true;
    if (colorId != null) return stock(colorId, talla) > 0;
    return colorIds.any((c) => stock(c, talla) > 0) || stockTalla(talla) > 0;
  }

  /// ¿Se puede elegir este color? Debe tener stock en todas las tallas ya elegidas; si no hay
  /// ninguna elegida, que tenga stock en alguna talla.
  bool colorHabilitado(String color) {
    if (sinInventario) return true;
    if (cantidades.isEmpty) return stockColor(color) > 0;
    return cantidades.keys.every((t) => stock(color, t) > 0);
  }

  List<String> get coloresPosibles => colorIds.where(colorHabilitado).toList();

  void elegirColor(String color) {
    if (!colorHabilitado(color)) return;
    colorId = color;
    if (sinInventario) return;
    // Sin color se pudo pedir más pares de los que tiene este color: se ajusta a su stock.
    for (final t in cantidades.keys.toList()) {
      final tope = stock(color, t);
      if (tope == 0) {
        cantidades.remove(t);
      } else if (cantidades[t]! > tope) {
        cantidades[t] = tope;
      }
    }
  }

  void quitarColor() => colorId = null;

  /// Suma un par de [talla] (sin pasarse del stock). Devuelve false si no se pudo.
  bool agregarTalla(double talla) {
    if (!tallaHabilitada(talla)) return false;
    final actual = cantidades[talla] ?? 0;
    // El tope considera el color si ya hay uno; si no, se calcula al elegirlo.
    final tope = stockMaximo(talla);
    if (actual >= tope) return false;
    cantidades[talla] = actual + 1;
    _autoElegirColor();
    return true;
  }

  void quitarUnPar(double talla) {
    final actual = cantidades[talla] ?? 0;
    if (actual <= 1) {
      cantidades.remove(talla);
    } else {
      cantidades[talla] = actual - 1;
    }
  }

  void quitarTalla(double talla) => cantidades.remove(talla);

  void limpiar() {
    cantidades.clear();
  }

  /// Si no hay color elegido y solo uno cumple con las tallas elegidas, se elige.
  void _autoElegirColor() {
    if (colorId != null || sinInventario) return;
    final posibles = coloresPosibles;
    if (posibles.length == 1) colorId = posibles.first;
  }

  /// Para dejar lista una talla (por ejemplo la detectada al escanear). Devuelve si se aplicó.
  bool preseleccionarTalla(double talla) => agregarTalla(talla);

  /// Si hay un solo color con stock, o el producto tiene un solo color, se deja elegido.
  void preseleccionarColorUnico() {
    if (colorId != null) return;
    if (colorIds.length == 1) {
      colorId = colorIds.first;
      return;
    }
    _autoElegirColor();
  }

  int get totalPares => cantidades.values.fold(0, (s, q) => s + q);

  bool get hayColores => colorIds.isNotEmpty;

  /// ¿Falta algo para poder agregar? Devuelve el mensaje o null si ya se puede.
  String? get pendiente {
    if (cantidades.isEmpty) return hayColores && colorId == null ? 'Elige un color y una talla' : 'Elige una talla';
    if (hayColores && colorId == null) return 'Elige un color';
    return null;
  }

  bool get puedeAgregar => totalPares > 0 && pendiente == null;

  /// Total en pesos según un precio por talla.
  double total(double Function(double talla) precio) {
    var t = 0.0;
    cantidades.forEach((talla, q) => t += precio(talla) * q);
    return t;
  }
}
