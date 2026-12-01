import 'package:flutter_test/flutter_test.dart';
import 'package:zapateria_flutter/services/etiqueta_bytes.dart';

int _cuenta(List<int> bytes, List<int> patron) {
  var n = 0;
  for (var i = 0; i <= bytes.length - patron.length; i++) {
    var ok = true;
    for (var j = 0; j < patron.length; j++) {
      if (bytes[i + j] != patron[j]) { ok = false; break; }
    }
    if (ok) n++;
  }
  return n;
}

void main() {
  const corte = [0x1D, 0x56, 0x00];
  const codigo128 = [0x1D, 0x6B, 0x49];

  group('EtiquetaBytes.lineaProducto', () {
    test('producto en mayúsculas con el modelo', () {
      expect(EtiquetaBytes.lineaProducto('Karemboo', '090'), 'KAREMBOO  mod. 090');
    });
    test('sin modelo no deja el sufijo', () {
      expect(EtiquetaBytes.lineaProducto('Paola', ''), 'PAOLA');
    });
    test('un nombre muy largo se corta y conserva el modelo', () {
      final l = EtiquetaBytes.lineaProducto('A' * 60, '1200');
      expect(l.length, lessThanOrEqualTo(EtiquetaBytes.maxColumnas));
      expect(l.endsWith('mod. 1200'), isTrue);
    });
  });

  group('EtiquetaBytes.build', () {
    test('una etiqueta: un código de barras Code 128 con su dato y un corte', () {
      final b = EtiquetaBytes.build(nombre: 'Karemboo', modelo: '090', codigo: '512345071004');
      expect(_cuenta(b, codigo128), 1);
      expect(_cuenta(b, corte), 1);
      expect(_cuenta(b, '512345071004'.codeUnits), 1);
      expect(_cuenta(b, 'KAREMBOO  mod. 090'.codeUnits), 1);
    });

    test('N copias: N códigos y N cortes', () {
      final b = EtiquetaBytes.build(nombre: 'Paola', modelo: '700', codigo: '012321946940', copias: 5);
      expect(_cuenta(b, codigo128), 5);
      expect(_cuenta(b, corte), 5);
    });

    test('copias menores que 1 imprimen una', () {
      final b = EtiquetaBytes.build(nombre: 'x', modelo: '', codigo: '123', copias: 0);
      expect(_cuenta(b, corte), 1);
    });

    test('códigos de proveedor con letras pasan tal cual', () {
      final b = EtiquetaBytes.build(nombre: 'spook', modelo: '1230', codigo: '549001230SPOOK24');
      expect(_cuenta(b, '549001230SPOOK24'.codeUnits), 1);
    });

    test('nunca imprime un precio', () {
      final b = EtiquetaBytes.build(nombre: 'Karemboo', modelo: '090', codigo: '512345071004');
      expect(_cuenta(b, [0x24]), 0); // no hay "$"
    });
  });
}
