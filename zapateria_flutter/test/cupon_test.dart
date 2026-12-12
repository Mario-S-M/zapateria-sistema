import 'package:flutter_test/flutter_test.dart';
import 'package:zapateria_flutter/models/cupon_models.dart';
import 'package:zapateria_flutter/models/models.dart';
import 'package:zapateria_flutter/providers/cart_provider.dart';
import 'package:zapateria_flutter/services/cupon_service.dart';

ZapatoModel _zapato() => ZapatoModel(
      id: 'z1',
      codigoBarras: '123',
      nombre: 'Bota',
      modelo: 'B1',
      precioCompra: 100,
      precioPublico: 500,
      medidaInicio: 22,
      medidaFin: 28,
      colores: const [],
      createdAt: '',
      updatedAt: '',
    );

CuponModel _cupon(double saldo, {String estado = 'ACTIVO', DateTime? vence}) => CuponModel(
      codigo: 'CUP-7K2M9XQ4TD8R',
      clienteNombre: 'Ana',
      clienteTelefono: '4431234567',
      saldo: saldo,
      montoInicial: saldo,
      estado: estado,
      vence: vence ?? DateTime.now().add(const Duration(days: 30)),
    );

CartProvider _carrito(double precio) =>
    CartProvider()..addItem(_zapato(), 1, precio, colorId: 'c', talla: 25);

void main() {
  group('CartProvider con cupón', () {
    test('sin cupón: nada cambia', () {
      final c = _carrito(500);
      expect(c.montoCupon, 0);
      expect(c.restantePorCobrar, 500);
      expect(c.saldoCuponRestante, 0);
    });

    test('cupón que cubre todo: restante 0 y sobra saldo', () {
      final c = _carrito(500)..aplicarCupon(_cupon(800));
      expect(c.montoCupon, 500);
      expect(c.restantePorCobrar, 0);
      expect(c.saldoCuponRestante, 300);
    });

    test('cupón parcial: cubre su saldo y el resto se cobra', () {
      final c = _carrito(500)..aplicarCupon(_cupon(200));
      expect(c.montoCupon, 200);
      expect(c.restantePorCobrar, 300);
      expect(c.saldoCuponRestante, 0);
    });

    test('quitar cupón regresa al total', () {
      final c = _carrito(500)..aplicarCupon(_cupon(200));
      c.quitarCupon();
      expect(c.cupon, isNull);
      expect(c.montoCupon, 0);
      expect(c.restantePorCobrar, 500);
    });

    test('al terminar la venta (clearCart) se limpia el cupón', () {
      final c = _carrito(500)..aplicarCupon(_cupon(200));
      c.clearCart();
      expect(c.cupon, isNull);
      expect(c.montoCupon, 0);
    });

    test('si baja el total, el cupón se ajusta', () {
      final c = _carrito(500)..aplicarCupon(_cupon(300));
      c.removeItem(c.items.first.key);
      expect(c.montoCupon, 0);
      expect(c.restantePorCobrar, 0);
    });
  });

  group('CuponModel', () {
    test('parsea la respuesta del servidor', () {
      final m = CuponModel.fromJson({
        'codigo': 'CUP-ABC',
        'clienteNombre': 'Ana',
        'clienteTelefono': '4431234567',
        'saldo': '150.50',
        'montoInicial': 200,
        'estado': 'ACTIVO',
        'vence': '2099-06-12T06:00:00.000Z',
      });
      expect(m.saldo, 150.5);
      expect(m.montoInicial, 200);
      expect(m.aplicable, isTrue);
      expect(m.motivoNoAplicable, isNull);
    });

    test('usado, reemplazado y vencido muestran su motivo', () {
      expect(_cupon(0, estado: 'USADO').motivoNoAplicable, contains('usado'));
      expect(_cupon(0, estado: 'REEMPLAZADO').motivoNoAplicable, contains('otro cupón'));
      expect(_cupon(10, estado: 'VENCIDO').motivoNoAplicable, contains('vencido'));
      expect(_cupon(10, vence: DateTime(2020)).motivoNoAplicable, contains('vencido'));
    });

    test('esCodigoCupon', () {
      expect(esCodigoCupon('CUP-7K2M9XQ4TD8R'), isTrue);
      expect(esCodigoCupon(' cup-abc '), isTrue);
      expect(esCodigoCupon('V-123'), isFalse);
    });
  });

  group('Cierre de caja con cupón', () {
    test('totalCupon sale del reporte y por defecto es 0', () {
      final base = {
        'fecha': '2026-12-12',
        'inversionistas': [],
        'totalDia': 1000,
        'totalEfectivo': 600,
        'totalTarjeta': 100,
      };
      expect(CierreCajaDia.fromJson(base).totalCupon, 0);
      final d = CierreCajaDia.fromJson({...base, 'totalCupon': '300'});
      expect(d.totalCupon, 300);
      // El cupón no se suma a lo que debe haber en caja.
      expect(d.totalEfectivo + d.totalTarjeta + d.totalCupon, d.totalDia);
    });

    test('VentaModel expone montoCupon', () {
      final v = VentaModel.fromJson({
        'id': '1',
        'folio': 'V-1',
        'fecha': '2026-12-12',
        'total': 500,
        'items': [],
        'montoCupon': '200',
        'createdAt': '',
        'updatedAt': '',
      });
      expect(v.montoCupon, 200);
    });
  });
}
