import 'package:flutter_test/flutter_test.dart';
import 'package:zapateria_flutter/models/models.dart';

ZapatoModel _zapato(int inicio, int fin) => ZapatoModel(
      id: 'z1',
      codigoBarras: '123',
      nombre: 'retox',
      modelo: '1312',
      precioCompra: 100,
      precioPublico: 200,
      medidaInicio: inicio,
      medidaFin: fin,
      colores: const [],
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    );

void main() {
  group('ZapatoModel.rangoTallas', () {
    test('muestra el rango con guion', () {
      expect(_zapato(22, 26).rangoTallas, '22-26');
    });

    test('rango infantil', () {
      expect(_zapato(18, 21).rangoTallas, '18-21');
    });

    test('una sola talla no repite el número', () {
      expect(_zapato(24, 24).rangoTallas, '24');
    });
  });

  group('precio por numeración (un solo zapato 12-21 con 3 rangos)', () {
    PrecioRangoModel rango(double ini, double fin, double compra, double publico) =>
        PrecioRangoModel(
          id: '$ini', zapatoId: 'z1',
          medidaInicio: ini, medidaFin: fin,
          precioCompra: compra, precioPublico: publico,
        );

    ZapatoModel zapatoConRangos({int inicio = 12, int fin = 21, List<PrecioRangoModel>? rangos}) =>
        ZapatoModel(
          id: 'z1', codigoBarras: '123', nombre: 'tenis', modelo: '060',
          precioCompra: 100, precioPublico: 999,
          medidaInicio: inicio, medidaFin: fin,
          colores: const [],
          precioRangos: rangos ?? [rango(12, 14, 80, 140), rango(15, 17, 100, 170), rango(18, 21, 120, 200)],
          createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
        );

    test('cada talla toma el precio de su rango', () {
      final z = zapatoConRangos();
      expect(z.getPrecioPublicoForTalla(12), 140);
      expect(z.getPrecioPublicoForTalla(16), 170);
      expect(z.getPrecioPublicoForTalla(21), 200);
      expect(z.getPrecioCompraForTalla(13), 80);
    });

    test('las medias tallas entre rangos toman el rango de abajo', () {
      final z = zapatoConRangos();
      expect(z.getPrecioPublicoForTalla(14.5), 140);
      expect(z.getPrecioPublicoForTalla(17.5), 170);
    });

    test('un rango que termina en talla entera incluye su media (18-21 cubre 21.5)', () {
      final z = zapatoConRangos();
      expect(z.getPrecioPublicoForTalla(21), 200);
      expect(z.getPrecioPublicoForTalla(21.5), 200);
      // Y no se pasa de ahí: 22 ya no es del último rango.
      expect(z.getPrecioPublicoForTalla(22), 999);
    });

    test('con tallas 12-21 los rangos hasta 21 cubren todo y no aparece el precio base', () {
      expect(zapatoConRangos(inicio: 12, fin: 21).preciosPublico, [140, 170, 200]);
    });

    test('fuera de todos los rangos se usa el precio base', () {
      final z = zapatoConRangos(inicio: 10, fin: 25, rangos: [rango(12, 14, 80, 140)]);
      expect(z.getPrecioPublicoForTalla(11), 999);
      expect(z.getPrecioPublicoForTalla(20), 999);
    });

    test('la tarjeta muestra los precios posibles', () {
      expect(zapatoConRangos().preciosPublico, [140, 170, 200]);
      // Sin cubrir todas las tallas, el precio base también es posible.
      expect(zapatoConRangos(inicio: 10, fin: 25, rangos: [rango(12, 14, 80, 140)]).preciosPublico, [140, 999]);
      // Sin rangos: solo el precio base.
      expect(zapatoConRangos(rangos: const []).preciosPublico, [999]);
    });
  });
}
