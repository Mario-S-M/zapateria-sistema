import 'package:dio/dio.dart';
import 'package:zapateria_flutter/providers/cart_provider.dart';

/// Una línea del carrito que el servidor rechazó porque ya no alcanza el stock.
class FaltanteStock {
  final String zapatoId;
  final String colorId;
  final double talla;
  final int disponibles;
  const FaltanteStock({
    required this.zapatoId,
    required this.colorId,
    required this.talla,
    required this.disponibles,
  });
}

/// Si [error] es el 409 "ya no hay stock suficiente" del servidor, devuelve lo que no alcanzó.
/// Es lo que pasa cuando otro vendedor se llevó el par primero. Si no, devuelve null.
List<FaltanteStock>? faltantesDeError(Object error) {
  if (error is! DioException || error.response?.statusCode != 409) return null;
  final data = error.response?.data;
  if (data is! Map || data['faltantes'] is! List) return null;
  final lista = <FaltanteStock>[];
  for (final f in data['faltantes'] as List) {
    if (f is! Map) continue;
    lista.add(FaltanteStock(
      zapatoId: f['zapatoId'].toString(),
      colorId: f['colorId'].toString(),
      talla: double.parse(f['talla'].toString()),
      disponibles: (f['disponibles'] as num).toInt(),
    ));
  }
  return lista.isEmpty ? null : lista;
}

/// Las líneas de texto del aviso del servidor ("Karemboo (Café) talla 24: pides 2, solo queda 1.").
List<String> mensajesDeStock(Object error) {
  if (error is! DioException) return const [];
  final m = error.response?.data is Map ? (error.response!.data as Map)['message'] : null;
  if (m is List) return m.skip(1).map((e) => e.toString()).toList();
  return const [];
}

/// Ajusta el carrito a lo que sí hay: quita las líneas sin stock y baja las cantidades.
/// Devuelve cuántas líneas cambió.
int ajustarCarrito(CartProvider cart, List<FaltanteStock> faltantes) {
  var cambios = 0;
  for (final f in faltantes) {
    final lineas = cart.items
        .where((i) => i.zapato.id == f.zapatoId && i.colorId == f.colorId && i.talla == f.talla)
        .toList();
    for (final linea in lineas) {
      cart.updateQuantity(linea.key, f.disponibles); // 0 quita la línea
      cambios++;
    }
  }
  return cambios;
}
