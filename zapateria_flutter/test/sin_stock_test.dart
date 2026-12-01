import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zapateria_flutter/models/models.dart';
import 'package:zapateria_flutter/providers/cart_provider.dart';
import 'package:zapateria_flutter/utils/sin_stock.dart';

DioException _error(int status, Object? data) {
  final req = RequestOptions(path: '/ventas');
  return DioException(requestOptions: req, response: Response(requestOptions: req, statusCode: status, data: data));
}

ZapatoModel _zapato(String id) => ZapatoModel(
      id: id, codigoBarras: '1', nombre: 'Karemboo', modelo: '090',
      precioCompra: 100, precioPublico: 200, medidaInicio: 22, medidaFin: 26,
      colores: const [], createdAt: 'x', updatedAt: 'x');

void main() {
  final cuerpo409 = {
    'statusCode': 409,
    'message': ['Ya no hay stock suficiente:', 'Karemboo (Café) talla 24: pides 2, solo queda 1.'],
    'faltantes': [
      {'zapatoId': 'z1', 'colorId': 'c1', 'talla': 24, 'cantidad': 2, 'disponibles': 1},
      {'zapatoId': 'z2', 'colorId': 'c1', 'talla': 25.5, 'cantidad': 1, 'disponibles': 0},
    ],
  };

  group('faltantesDeError', () {
    test('reconoce el 409 de falta de stock', () {
      final f = faltantesDeError(_error(409, cuerpo409))!;
      expect(f.length, 2);
      expect(f[0].talla, 24);
      expect(f[1].talla, 25.5);
      expect(f[1].disponibles, 0);
    });
    test('otros errores no se tratan como falta de stock', () {
      expect(faltantesDeError(_error(400, cuerpo409)), isNull);
      expect(faltantesDeError(_error(409, {'message': 'otro conflicto'})), isNull);
      expect(faltantesDeError(StateError('x')), isNull);
    });
    test('las líneas de texto saltan el título', () {
      expect(mensajesDeStock(_error(409, cuerpo409)), ['Karemboo (Café) talla 24: pides 2, solo queda 1.']);
    });
  });

  group('ajustarCarrito', () {
    test('baja la cantidad a lo disponible y quita la línea sin stock', () {
      final cart = CartProvider();
      cart.addItem(_zapato('z1'), 2, 200, colorId: 'c1', talla: 24);
      cart.addItem(_zapato('z2'), 1, 200, colorId: 'c1', talla: 25.5);
      cart.addItem(_zapato('z3'), 1, 200, colorId: 'c1', talla: 23); // no está en la lista: no se toca
      final cambios = ajustarCarrito(cart, faltantesDeError(_error(409, cuerpo409))!);
      expect(cambios, 2);
      expect(cart.items.length, 2);
      expect(cart.items.firstWhere((i) => i.zapato.id == 'z1').cantidad, 1);
      expect(cart.items.any((i) => i.zapato.id == 'z2'), isFalse);
      expect(cart.items.firstWhere((i) => i.zapato.id == 'z3').cantidad, 1);
    });
  });
}
