import 'package:flutter_test/flutter_test.dart';
import 'package:zapateria_flutter/models/cupon_models.dart';

void main() {
  test('lee la lista: estado, canjes, apartado de origen y cupón que lo reemplazó', () {
    final p = CuponPage.fromJson({
      'data': [
        {
          'codigo': 'CUP-AAA',
          'clienteNombre': 'María López',
          'clienteTelefono': '4431234567',
          'montoInicial': 170,
          'saldo': '0.00',
          'estado': 'REEMPLAZADO',
          'vence': '2027-06-01T00:00:00.000Z',
          'apartadoFolio': 'AP-7',
          'reemplazadoPor': 'CUP-BBB',
          'canjes': [
            {'ventaFolio': 'V-1', 'fecha': '2026-12-20T18:00:00.000Z', 'monto': 50},
          ],
        },
        {'codigo': 'CUP-BBB', 'montoInicial': '120.00', 'saldo': '120.00', 'estado': 'ACTIVO'},
      ],
      'total': 2,
      'page': 1,
      'totalPages': 1,
      'resumen': {'ACTIVO': 1, 'REEMPLAZADO': 1},
      'saldoActivo': '120.00',
    });
    expect(p.data, hasLength(2));
    final a = p.data.first;
    expect(a.etiqueta, 'CANJEADO PARCIAL');
    expect(a.apartadoFolio, 'AP-7');
    expect(a.reemplazadoPor, 'CUP-BBB');
    expect(a.canjes.single.ventaFolio, 'V-1');
    expect(a.canjeado, 50);
    expect(a.disponible, isFalse);
    expect(p.data.last.etiqueta, 'DISPONIBLE');
    expect(p.data.last.disponible, isTrue);
    expect(p.resumen['ACTIVO'], 1);
    expect(p.saldoActivo, 120);
  });

  test('etiquetas de cada estado', () {
    String et(String estado) => CuponLista.fromJson(
        {'codigo': 'CUP-X', 'estado': estado, 'montoInicial': 1, 'saldo': 0}).etiqueta;
    expect(et('USADO'), 'CANJEADO');
    expect(et('VENCIDO'), 'VENCIDO');
    expect(et('ACTIVO'), 'DISPONIBLE');
  });
}
