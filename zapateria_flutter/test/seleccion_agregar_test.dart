import 'package:flutter_test/flutter_test.dart';
import 'package:zapateria_flutter/models/models.dart';
import 'package:zapateria_flutter/utils/seleccion_agregar.dart';

InventarioItemModel _inv(String color, double talla, int cant) =>
    InventarioItemModel(id: '$color$talla', zapatoId: 'z', colorId: color, talla: talla, cantidad: cant);

void main() {
  // Negro: 24 (2 pares), 25 (1); Azul: 25 (3), 26 (1)
  List<InventarioItemModel> inventario() =>
      [_inv('negro', 24, 2), _inv('negro', 25, 1), _inv('azul', 25, 3), _inv('azul', 26, 1)];
  SeleccionAgregar sel() => SeleccionAgregar(inventario: inventario(), colorIds: ['negro', 'azul']);

  group('colores distintos en el mismo pedido', () {
    test('un negro en 24 y un azul en 26 conviven; cambiar de color no quita nada', () {
      final s = sel();
      s.elegirColor('negro');
      expect(s.agregar(24), isTrue);
      s.elegirColor('azul');
      expect(s.agregar(26), isTrue);
      expect(s.lineas.length, 2);
      expect(s.pares('negro', 24), 1);
      expect(s.pares('azul', 26), 1);
      s.elegirColor('negro');
      expect(s.pares('azul', 26), 1);
    });
    test('la misma talla en dos colores son dos líneas', () {
      final s = sel();
      s.elegirColor('negro');
      s.agregar(25);
      s.elegirColor('azul');
      s.agregar(25);
      expect(s.lineas.length, 2);
      expect(s.totalPares, 2);
    });
    test('lo que se lleva de cada color', () {
      final s = sel();
      s.agregar(24);
      s.agregar(24);
      s.elegirColor('azul');
      s.agregar(26);
      expect(s.llevaColor('negro'), 2);
      expect(s.llevaColor('azul'), 1);
    });
  });

  group('stock por color', () {
    test('no pasa del stock de ese color y talla', () {
      final s = sel();
      s.elegirColor('negro');
      expect(s.agregar(25), isTrue);
      expect(s.agregar(25), isFalse); // negro 25 solo tiene 1
      s.elegirColor('azul');
      expect(s.agregar(25), isTrue); // azul 25 tiene 3
    });
    test('una talla que ese color no tiene no se puede agregar', () {
      final s = sel();
      s.elegirColor('negro');
      expect(s.tallaHabilitada('negro', 26), isFalse);
      expect(s.agregar(26), isFalse);
      expect(s.tallaExiste(26), isTrue); // en azul sí hay
      expect(s.tallaExiste(30), isFalse);
    });
    test('un color sin pares no se puede mirar', () {
      final s = SeleccionAgregar(inventario: [_inv('negro', 24, 1), _inv('azul', 25, 0)], colorIds: ['negro', 'azul']);
      s.elegirColor('azul');
      expect(s.color, 'negro');
    });
  });

  group('cantidades', () {
    test('quitar un par resta de uno en uno y al llegar a 0 quita la línea', () {
      final s = sel();
      s.agregar(24);
      s.agregar(24);
      final linea = (color: 'negro', talla: 24.0);
      s.quitarUnPar(linea);
      expect(s.pares('negro', 24), 1);
      s.quitarUnPar(linea);
      expect(s.lineas.isEmpty, isTrue);
    });
    test('el total usa el precio de cada talla', () {
      final s = sel();
      s.agregar(24);
      s.elegirColor('azul');
      s.agregar(26);
      expect(s.total((t) => t == 24 ? 300 : 340), 640);
    });
  });

  group('producto sin inventario registrado', () {
    test('todo se puede elegir y el tope es 10', () {
      final s = SeleccionAgregar(inventario: const [], colorIds: ['negro']);
      for (var i = 0; i < 10; i++) {
        expect(s.agregar(24), isTrue);
      }
      expect(s.agregar(24), isFalse);
    });
  });

  group('arranque', () {
    test('empieza mirando el primer color con pares', () {
      final s = SeleccionAgregar(inventario: [_inv('negro', 24, 0), _inv('azul', 25, 2)], colorIds: ['negro', 'azul']);
      s.colorInicial();
      expect(s.color, 'azul');
    });
    test('la talla escaneada se mira en el primer color que la tenga, sin agregar pares', () {
      final s = sel();
      expect(s.prepararTalla(26), isTrue);
      expect(s.color, 'azul');
      expect(s.totalPares, 0);
      expect(s.prepararTalla(30), isFalse);
    });
    test('sin pares no se puede agregar', () {
      expect(sel().puedeAgregar, isFalse);
    });
  });
}
