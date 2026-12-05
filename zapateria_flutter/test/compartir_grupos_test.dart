import 'package:flutter_test/flutter_test.dart';
import 'package:zapateria_flutter/screens/compartir_grupos_screen.dart';

void main() {
  final ahora = DateTime(2026, 12, 5, 15);

  test('deja una hora desde el último grupo compartido', () {
    final antes = ahora.subtract(const Duration(minutes: 20));
    expect(esperaHasta([null, antes], ahora), DateTime(2026, 12, 5, 15, 40));
  });

  test('sin anuncios recientes no hay espera', () {
    expect(esperaHasta([null, ahora.subtract(const Duration(hours: 2))], ahora), isNull);
    expect(esperaHasta([], ahora), isNull);
  });
}
