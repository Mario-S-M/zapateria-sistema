import 'package:zapateria_flutter/utils/apartado_reglas.dart';
import 'package:zapateria_flutter/utils/price_utils.dart';

class TicketItem {
  final String nombre;
  final String modelo;
  final String? color;
  final double? talla;
  final int cantidad;
  final double precioUnitario;

  const TicketItem({
    required this.nombre,
    required this.modelo,
    this.color,
    this.talla,
    required this.cantidad,
    required this.precioUnitario,
  });

  double get subtotal => precioUnitario * cantidad;
}

class TicketAbono {
  final DateTime fecha;
  final double monto;
  final String metodoPago;

  const TicketAbono({required this.fecha, required this.monto, required this.metodoPago});
}

class TicketData {
  final String folio;
  final DateTime fecha;
  final List<TicketItem> items;
  final double total;
  final String metodoPago;
  final double? montoTarjeta;
  final double? montoRecibido;
  final double? cambio;
  final String tipoPrecio;
  final String? inversionistaNombre;
  final String? clienteNombre;
  final String? clienteTelefono;

  /// Si no es null, el ticket es de un apartado (con histórico de abonos).
  final List<TicketAbono>? abonos;
  final double? saldo;

  /// Fecha límite del apartado (solo apartados).
  final DateTime? vence;

  /// Si el apartado ya usó su extensión de una semana.
  final bool extendido;

  /// Cupón canjeado en esta venta (solo ventas): monto aplicado, código y saldo que sobró.
  final double? montoCupon;
  final String? cuponCodigo;
  final double? cuponSaldoRestante;

  bool get esApartado => abonos != null;

  /// Línea del ticket sobre la extensión del plazo (null si no aplica).
  String? get lineaExtension {
    if (!esApartado) return null;
    if (extendido) return 'Plazo extendido: último plazo';
    final m = abonarParaExtender;
    return m == null ? null : 'Para extender 1 semana: abonar \$${formatPrice(m)}';
  }

  /// Monto a abonar para extender 1 semana; null si ya está extendido o no hay saldo.
  double? get abonarParaExtender {
    if (!esApartado || extendido) return null;
    final s = saldo ?? 0;
    return s > 0 ? montoParaExtender(s) : null;
  }

  const TicketData({
    required this.folio,
    required this.fecha,
    required this.items,
    required this.total,
    required this.metodoPago,
    this.montoTarjeta,
    this.montoRecibido,
    this.cambio,
    required this.tipoPrecio,
    this.inversionistaNombre,
    this.clienteNombre,
    this.clienteTelefono,
    this.abonos,
    this.saldo,
    this.vence,
    this.extendido = false,
    this.montoCupon,
    this.cuponCodigo,
    this.cuponSaldoRestante,
  });

  TicketData copyWith({String? clienteNombre}) => TicketData(
        folio: folio,
        fecha: fecha,
        items: items,
        total: total,
        metodoPago: metodoPago,
        montoTarjeta: montoTarjeta,
        montoRecibido: montoRecibido,
        cambio: cambio,
        tipoPrecio: tipoPrecio,
        inversionistaNombre: inversionistaNombre,
        clienteNombre: clienteNombre ?? this.clienteNombre,
        clienteTelefono: clienteTelefono,
        abonos: abonos,
        saldo: saldo,
        vence: vence,
        extendido: extendido,
        montoCupon: montoCupon,
        cuponCodigo: cuponCodigo,
        cuponSaldoRestante: cuponSaldoRestante,
      );
}
