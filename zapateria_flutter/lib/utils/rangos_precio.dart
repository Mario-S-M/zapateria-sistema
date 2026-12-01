import 'package:zapateria_flutter/services/zapato_service.dart';

/// Lógica de los precios por rango de talla del formulario del calzado.
///
/// Cuando un zapato tiene rangos de precio, el precio base (el que se guarda en
/// `precioCompra` / `precioPublico`) ya no se captura: se toma del primer rango.

/// Un rango es utilizable si tiene tallas válidas y precio público mayor a 0.
bool rangoValido(PrecioRangoDto r) =>
    r.medidaInicio > 0 && r.medidaFin >= r.medidaInicio && r.precioPublico > 0;

/// Rango con la talla inicial más baja: sus precios son el precio base del zapato.
PrecioRangoDto? rangoBase(List<PrecioRangoDto> rangos) {
  if (rangos.isEmpty) return null;
  var base = rangos.first;
  for (final r in rangos) {
    if (r.medidaInicio < base.medidaInicio) base = r;
  }
  return base;
}

/// Tallas MX (enteras) que cubren el rango propio del zapato y todos sus rangos de precio.
/// Así no queda ninguna talla con precio fuera del rango de tallas del zapato.
/// La talla final incluye su media, por eso un rango que termina en 17.5 pide fin 17.
({int inicio, int fin}) tallasQueCubren(int inicio, int fin, List<PrecioRangoDto> rangos) {
  var ini = inicio;
  var fi = fin;
  for (final r in rangos) {
    if (ini == 0 || r.medidaInicio.floor() < ini) ini = r.medidaInicio.floor();
    if (r.medidaFin.floor() > fi) fi = r.medidaFin.floor();
  }
  return (inicio: ini, fin: fi);
}

/// Texto para un campo numérico: sin decimales si es entero ("14"), con ellos si no ("14.5").
String numeroParaCampo(double v) => v == v.truncateToDouble() ? v.toInt().toString() : v.toString();
