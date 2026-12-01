import 'package:flutter_test/flutter_test.dart';
import 'package:zapateria_flutter/utils/tallas_zapato.dart';

void main() {
  group('tallasDelZapato', () {
    test('18 a 21 incluye el 21.5 sin tener que capturar 22', () {
      expect(tallasDelZapato(18, 21), [18, 18.5, 19, 19.5, 20, 20.5, 21, 21.5]);
    });

    test('la talla final siempre trae su media', () {
      final t = tallasDelZapato(22, 26);
      expect(t.first, 22);
      expect(t.last, 26.5);
      expect(t.length, 10);
    });

    test('una sola talla da la entera y su media', () {
      expect(tallasDelZapato(24, 24), [24, 24.5]);
    });

    test('rango invertido no genera tallas', () {
      expect(tallasDelZapato(25, 22), isEmpty);
    });
  });
}
