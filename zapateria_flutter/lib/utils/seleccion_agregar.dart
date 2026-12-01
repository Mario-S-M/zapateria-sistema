import 'package:zapateria_flutter/models/models.dart';

/// Una línea de lo que se lleva: un color en una talla.
typedef LineaAgregar = ({String? color, double talla});

/// Lógica de la hoja "Agregar al carrito". Cada línea es (color, talla), así que se puede llevar
/// un negro en 23 y un marino en 24 a la vez. [color] es solo el color que se está mirando: cambiarlo
/// no quita lo ya elegido.
class SeleccionAgregar {
  /// Tope de pares por línea cuando el producto no tiene inventario registrado.
  static const int topeSinInventario = 10;

  final List<InventarioItemModel> inventario;
  final List<String> colorIds;

  /// Color que se está mirando (null solo si el producto no tiene colores).
  String? color;

  /// Lo elegido, en el orden en que se fue agregando.
  final Map<LineaAgregar, int> lineas = {};

  SeleccionAgregar({required this.inventario, required this.colorIds}) {
    color = colorIds.isEmpty ? null : colorIds.first;
  }

  /// Sin registros de inventario no hay control de stock: todo se puede elegir.
  bool get sinInventario => inventario.isEmpty;

  int stock(String? color, double talla) {
    var total = 0;
    for (final i in inventario) {
      if (i.colorId == color && i.talla == talla) total += i.cantidad;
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

  /// Pares que ya se llevan de un color.
  int llevaColor(String? color) =>
      lineas.entries.where((e) => e.key.color == color).fold(0, (s, e) => s + e.value);

  int pares(String? color, double talla) => lineas[(color: color, talla: talla)] ?? 0;

  int stockMaximo(String? color, double talla) => sinInventario ? topeSinInventario : stock(color, talla);

  bool tallaHabilitada(String? color, double talla) => sinInventario || stock(color, talla) > 0;

  bool colorHabilitado(String color) => sinInventario || stockColor(color) > 0;

  /// ¿Algún color tiene esta talla? (para apagar las tallas agotadas en todos).
  bool tallaExiste(double talla) => colorIds.isEmpty ? tallaHabilitada(null, talla) : colorIds.any((c) => tallaHabilitada(c, talla));

  /// Elige el color que se mira. No toca lo ya elegido.
  void elegirColor(String nuevo) {
    if (colorHabilitado(nuevo)) color = nuevo;
  }

  /// Un par más de (color actual, [talla]). Devuelve false si ya no hay.
  bool agregar(double talla) {
    if (!tallaHabilitada(color, talla)) return false;
    final llave = (color: color, talla: talla);
    final actual = lineas[llave] ?? 0;
    if (actual >= stockMaximo(color, talla)) return false;
    lineas[llave] = actual + 1;
    return true;
  }

  void quitarUnPar(LineaAgregar linea) {
    final actual = lineas[linea] ?? 0;
    if (actual <= 1) {
      lineas.remove(linea);
    } else {
      lineas[linea] = actual - 1;
    }
  }

  /// Deja lista una talla (por ejemplo la detectada al escanear): se mira en el primer color que
  /// la tenga. No agrega pares; solo coloca la vista. Devuelve si algún color la tiene.
  bool prepararTalla(double talla) {
    if (colorIds.isEmpty) return tallaHabilitada(null, talla);
    for (final c in colorIds) {
      if (tallaHabilitada(c, talla)) {
        color = c;
        return true;
      }
    }
    return false;
  }

  /// Arranca mirando el primer color que tenga pares.
  void colorInicial() {
    if (colorIds.isEmpty) return;
    color = colorIds.firstWhere(colorHabilitado, orElse: () => colorIds.first);
  }

  int get totalPares => lineas.values.fold(0, (s, q) => s + q);

  bool get puedeAgregar => totalPares > 0;

  /// Total en pesos según un precio por talla.
  double total(double Function(double talla) precio) {
    var t = 0.0;
    lineas.forEach((l, q) => t += precio(l.talla) * q);
    return t;
  }
}
