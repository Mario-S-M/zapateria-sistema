import 'package:zapateria_flutter/models/models.dart';

/// Un precio y las tallas a las que aplica, listo para mostrar en la tarjeta ("13-14" → $358).
class TarifaTalla {
  final String tallas;
  final double precio;
  const TarifaTalla(this.tallas, this.precio);

  @override
  String toString() => '$tallas → $precio';
}

String _num(double v) => v == v.truncateToDouble() ? v.toInt().toString() : v.toString();

/// "13-14", "22" o "13-14.5": una talla final con media (14.5) se muestra como 14,
/// porque la talla final ya incluye su media.
String etiquetaTallas(double inicio, double fin) {
  final finVisible = (fin - fin.floorToDouble()) == 0.5 ? fin.floorToDouble() : fin;
  return finVisible <= inicio ? _num(inicio) : '${_num(inicio)}-${_num(finVisible)}';
}

/// Precios de un zapato por talla para el tipo de cliente actual, en orden de talla.
///
/// - Sin rangos: una sola tarifa con todas las tallas del zapato.
/// - Con rangos: una tarifa por rango; los rangos contiguos con el mismo precio se juntan.
/// - Si hay tallas fuera de los rangos, se agrega "Otras tallas" con el precio base.
List<TarifaTalla> tarifasPorTalla(ZapatoModel z, TipoPrecio tipo) {
  double precio(double publico, double compra) {
    switch (tipo) {
      case TipoPrecio.publico:
        return publico;
      case TipoPrecio.mayorista:
        return compra * 1.3;
      case TipoPrecio.inversionista:
        return compra * 1.2;
    }
  }

  final base = precio(z.precioPublico, z.precioCompra);
  if (z.precioRangos.isEmpty) {
    return [TarifaTalla(etiquetaTallas(z.medidaInicio.toDouble(), z.medidaFin.toDouble()), base)];
  }

  final rangos = [...z.precioRangos]..sort((a, b) => a.medidaInicio.compareTo(b.medidaInicio));

  // Junta rangos contiguos con el mismo precio (p. ej. 13-14 y 15-17 a $358 → 13-17).
  final tramos = <({double inicio, double fin, double precio})>[];
  for (final r in rangos) {
    final p = precio(r.precioPublico, r.precioCompra);
    if (tramos.isNotEmpty && tramos.last.precio == p) {
      final ultimo = tramos.removeLast();
      tramos.add((inicio: ultimo.inicio, fin: r.medidaFin, precio: p));
    } else {
      tramos.add((inicio: r.medidaInicio, fin: r.medidaFin, precio: p));
    }
  }

  final tarifas = [for (final t in tramos) TarifaTalla(etiquetaTallas(t.inicio, t.fin), t.precio)];

  // La talla más alta del zapato es su talla final con su media; un rango que termina en
  // talla entera también cubre su media.
  final primero = rangos.first.medidaInicio;
  var ultimoFin = 0.0;
  for (final r in rangos) {
    final fin = r.medidaFin == r.medidaFin.floorToDouble() ? r.medidaFin + 0.5 : r.medidaFin;
    if (fin > ultimoFin) ultimoFin = fin;
  }
  if (z.medidaInicio < primero || z.medidaFin + 0.5 > ultimoFin) {
    tarifas.add(TarifaTalla('Otras tallas', base));
  }
  return tarifas;
}
