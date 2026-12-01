import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:zapateria_flutter/models/models.dart';
import 'package:zapateria_flutter/utils/busqueda_guardada.dart';
import 'package:zapateria_flutter/utils/tarifas_talla.dart';

PrecioRangoModel _rango(double ini, double fin, double compra, double publico) => PrecioRangoModel(
      id: '$ini', zapatoId: 'z1', medidaInicio: ini, medidaFin: fin,
      precioCompra: compra, precioPublico: publico);

ZapatoModel _zapato({int inicio = 13, int fin = 22, List<PrecioRangoModel> rangos = const []}) => ZapatoModel(
      id: 'z1', codigoBarras: '1', nombre: 'Karemboo', modelo: '090',
      precioCompra: 100, precioPublico: 999,
      medidaInicio: inicio, medidaFin: fin, colores: const [],
      precioRangos: rangos, createdAt: 'x', updatedAt: 'x');

// Los 3 Karemboo reales: 13-14.5 / 15-17.5 / 18-22
final _karemboo = [
  _rango(13, 14.5, 208, 358),
  _rango(15, 17.5, 216, 368),
  _rango(18, 22, 228, 378),
];

void main() {
  group('etiquetaTallas', () {
    test('rango normal', () => expect(etiquetaTallas(13, 14), '13-14'));
    test('un fin con media se muestra entero', () => expect(etiquetaTallas(13, 14.5), '13-14'));
    test('una sola talla', () => expect(etiquetaTallas(24, 24), '24'));
  });

  group('tarifasPorTalla', () {
    test('sin rangos: una sola tarifa con todas las tallas', () {
      final t = tarifasPorTalla(_zapato(inicio: 22, fin: 26), TipoPrecio.publico);
      expect(t.length, 1);
      expect(t.first.tallas, '22-26');
      expect(t.first.precio, 999);
    });

    test('Karemboo: tres tarifas en orden de talla', () {
      final t = tarifasPorTalla(_zapato(rangos: _karemboo), TipoPrecio.publico);
      expect(t.map((x) => x.tallas), ['13-14', '15-17', '18-22']);
      expect(t.map((x) => x.precio), [358, 368, 378]);
    });

    test('no importa el orden en que vengan los rangos', () {
      final t = tarifasPorTalla(_zapato(rangos: _karemboo.reversed.toList()), TipoPrecio.publico);
      expect(t.map((x) => x.tallas), ['13-14', '15-17', '18-22']);
    });

    test('mayorista e inversionista usan el precio de compra de cada rango', () {
      final may = tarifasPorTalla(_zapato(rangos: _karemboo), TipoPrecio.mayorista);
      expect(may.first.precio, closeTo(208 * 1.3, 0.001));
      final inv = tarifasPorTalla(_zapato(rangos: _karemboo), TipoPrecio.inversionista);
      expect(inv.last.precio, closeTo(228 * 1.2, 0.001));
    });

    test('rangos contiguos con el mismo precio se juntan', () {
      final t = tarifasPorTalla(
        _zapato(inicio: 13, fin: 17, rangos: [_rango(13, 14, 1, 358), _rango(15, 17, 1, 358)]),
        TipoPrecio.publico,
      );
      expect(t.length, 1);
      expect(t.first.tallas, '13-17');
    });

    test('si hay tallas fuera de los rangos agrega "Otras tallas" con el precio base', () {
      final t = tarifasPorTalla(_zapato(inicio: 10, fin: 22, rangos: [_rango(13, 14, 80, 358)]), TipoPrecio.publico);
      expect(t.map((x) => x.tallas), ['13-14', 'Otras tallas']);
      expect(t.last.precio, 999);
    });
  });

  group('BusquedaGuardada', () {
    test('guarda y recupera lo buscado', () async {
      SharedPreferences.setMockInitialValues({});
      expect(await BusquedaGuardada.leer(), '');
      await BusquedaGuardada.guardar('karemboo');
      expect(await BusquedaGuardada.leer(), 'karemboo');
    });

    test('borrar la búsqueda la quita', () async {
      SharedPreferences.setMockInitialValues({'zapatos_busqueda': 'retox'});
      await BusquedaGuardada.guardar('');
      expect(await BusquedaGuardada.leer(), '');
    });
  });
}
