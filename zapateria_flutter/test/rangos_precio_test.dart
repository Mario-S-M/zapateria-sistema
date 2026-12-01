import 'package:flutter_test/flutter_test.dart';
import 'package:zapateria_flutter/services/zapato_service.dart';
import 'package:zapateria_flutter/utils/rangos_precio.dart';

PrecioRangoDto _r(double ini, double fin, double compra, double publico) => PrecioRangoDto(
      medidaInicio: ini, medidaFin: fin, precioCompra: compra, precioPublico: publico);

void main() {
  // Los 3 Karemboo: 13-14.5 / 15-17.5 / 18-22
  final karemboo = [_r(18, 22, 228, 378), _r(13, 14.5, 208, 358), _r(15, 17.5, 216, 368)];

  group('rangoBase', () {
    test('toma el rango de talla más baja, sin importar el orden', () {
      final base = rangoBase(karemboo)!;
      expect(base.medidaInicio, 13);
      expect(base.precioCompra, 208);
      expect(base.precioPublico, 358);
    });

    test('sin rangos no hay base', () {
      expect(rangoBase([]), isNull);
    });
  });

  group('rangoValido', () {
    test('acepta un rango completo', () => expect(rangoValido(_r(13, 14.5, 208, 358)), isTrue));
    test('acepta una sola talla', () => expect(rangoValido(_r(15, 15, 100, 200)), isTrue));
    test('rechaza fin menor que inicio', () => expect(rangoValido(_r(18, 15, 100, 200)), isFalse));
    test('rechaza precio público en 0', () => expect(rangoValido(_r(13, 14, 100, 0)), isFalse));
    test('rechaza el rango vacío', () => expect(rangoValido(_r(0, 0, 0, 0)), isFalse));
  });

  group('tallasQueCubren', () {
    test('extiende las tallas del zapato para cubrir todos los rangos', () {
      final t = tallasQueCubren(18, 22, karemboo);
      expect(t.inicio, 13);
      expect(t.fin, 22);
    });

    test('la talla final incluye su media: un rango hasta 17.5 pide fin 17', () {
      final t = tallasQueCubren(15, 16, [_r(14.5, 17.5, 1, 2)]);
      expect(t.inicio, 14);
      expect(t.fin, 17);
    });

    test('no encoge las tallas que ya eran más amplias', () {
      final t = tallasQueCubren(10, 30, karemboo);
      expect(t.inicio, 10);
      expect(t.fin, 30);
    });

    test('sin rangos deja las tallas como están', () {
      final t = tallasQueCubren(22, 26, []);
      expect(t.inicio, 22);
      expect(t.fin, 26);
    });
  });

  group('numeroParaCampo', () {
    test('entero sin decimales', () => expect(numeroParaCampo(14), '14'));
    test('conserva la media talla', () => expect(numeroParaCampo(14.5), '14.5'));
    test('conserva centavos', () => expect(numeroParaCampo(208.5), '208.5'));
  });
}
