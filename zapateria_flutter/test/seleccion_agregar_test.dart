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

  group('sin orden obligatorio', () {
    test('talla primero: atenúa los colores que no la tienen y elige el único posible', () {
      final s = sel();
      expect(s.agregarTalla(24), isTrue);          // solo el negro tiene 24
      expect(s.colorId, 'negro');                  // se eligió solo
      expect(s.colorHabilitado('azul'), isFalse);
    });

    test('talla con dos colores posibles no elige color y deja las dos opciones', () {
      final s = sel();
      s.agregarTalla(25);
      expect(s.colorId, isNull);
      expect(s.coloresPosibles, ['negro', 'azul']);
      expect(s.pendiente, 'Elige un color');
      expect(s.puedeAgregar, isFalse);
      s.elegirColor('azul');
      expect(s.puedeAgregar, isTrue);
    });

    test('color primero: solo se habilitan las tallas con stock en ese color', () {
      final s = sel()..elegirColor('azul');
      expect(s.tallaHabilitada(25), isTrue);
      expect(s.tallaHabilitada(26), isTrue);
      expect(s.tallaHabilitada(24), isFalse);
      expect(s.agregarTalla(24), isFalse);
    });

    test('varias tallas: el color debe tener stock en todas', () {
      final s = sel();
      s.agregarTalla(25);
      s.agregarTalla(26); // solo azul tiene 26
      expect(s.colorId, 'azul');
      expect(s.colorHabilitado('negro'), isFalse);
    });
  });

  group('cantidades', () {
    test('no pasa del stock del color elegido', () {
      final s = sel()..elegirColor('negro');
      expect(s.agregarTalla(25), isTrue);
      expect(s.agregarTalla(25), isFalse); // solo hay 1
      expect(s.cantidades[25], 1);
    });

    test('sin color, el tope es el stock sumado de la talla', () {
      final s = sel();
      for (var i = 0; i < 4; i++) { s.agregarTalla(25); }
      expect(s.cantidades[25], 4); // 1 negro + 3 azul
      expect(s.agregarTalla(25), isFalse);
    });

    test('al elegir color después, las cantidades se ajustan al stock de ese color', () {
      final s = sel();
      for (var i = 0; i < 4; i++) { s.agregarTalla(25); } // 4 pares sin color (1 negro + 3 azul)
      s.elegirColor('negro');                              // el negro solo tiene 1
      expect(s.cantidades[25], 1);
    });

    test('quitar un par resta de uno en uno y al llegar a 0 quita la talla', () {
      final s = sel()..elegirColor('negro');
      s.agregarTalla(24); s.agregarTalla(24);
      s.quitarUnPar(24);
      expect(s.cantidades[24], 1);
      s.quitarUnPar(24);
      expect(s.cantidades.containsKey(24), isFalse);
    });

    test('el total usa el precio de cada talla', () {
      final s = sel()..elegirColor('azul');
      s.agregarTalla(25); s.agregarTalla(25); s.agregarTalla(26);
      expect(s.totalPares, 3);
      expect(s.total((t) => t == 26 ? 400 : 350), 350 * 2 + 400);
    });
  });

  group('producto sin inventario registrado', () {
    test('todo se puede elegir y el tope es 10', () {
      final s = SeleccionAgregar(inventario: const [], colorIds: ['negro', 'azul']);
      expect(s.sinInventario, isTrue);
      expect(s.tallaHabilitada(30), isTrue);
      for (var i = 0; i < 10; i++) { expect(s.agregarTalla(30), isTrue); }
      expect(s.agregarTalla(30), isFalse);
    });
  });

  group('preselección', () {
    test('un solo color: queda elegido', () {
      final s = SeleccionAgregar(inventario: [_inv('negro', 24, 1)], colorIds: ['negro'])..preseleccionarColorUnico();
      expect(s.colorId, 'negro');
    });

    test('talla detectada al escanear se deja lista', () {
      final s = sel()..preseleccionarTalla(24);
      expect(s.cantidades[24], 1);
      expect(s.colorId, 'negro');
      expect(s.puedeAgregar, isTrue);
    });

    test('los mensajes de lo que falta', () {
      final s = sel();
      expect(s.pendiente, 'Elige un color y una talla');
      s.elegirColor('azul');
      expect(s.pendiente, 'Elige una talla');
    });
  });
}
