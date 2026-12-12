/// Cupón de saldo a favor (se emite al cancelarse un apartado vencido o al usarse parcialmente
/// otro cupón). El cliente lo presenta con un código QR.
class CuponModel {
  final String codigo;
  final String clienteNombre;
  final String clienteTelefono;
  final double saldo;
  final double montoInicial;

  /// ACTIVO | USADO | REEMPLAZADO | VENCIDO
  final String estado;
  final DateTime? vence;

  const CuponModel({
    required this.codigo,
    required this.clienteNombre,
    required this.clienteTelefono,
    required this.saldo,
    required this.montoInicial,
    required this.estado,
    this.vence,
  });

  factory CuponModel.fromJson(Map<String, dynamic> json) {
    return CuponModel(
      codigo: json['codigo'] as String,
      clienteNombre: json['clienteNombre'] as String? ?? '',
      clienteTelefono: json['clienteTelefono'] as String? ?? '',
      saldo: double.parse((json['saldo'] ?? 0).toString()),
      montoInicial: double.parse((json['montoInicial'] ?? 0).toString()),
      estado: (json['estado'] as String? ?? 'ACTIVO').toUpperCase(),
      vence: json['vence'] != null ? DateTime.tryParse(json['vence'].toString())?.toLocal() : null,
    );
  }

  bool get vencidoPorFecha => vence != null && vence!.isBefore(DateTime.now());

  /// Se puede aplicar a una venta: activo, con saldo y dentro de su vigencia.
  bool get aplicable => estado == 'ACTIVO' && saldo > 0 && !vencidoPorFecha;

  /// Motivo por el que no se puede usar (null si es aplicable).
  String? get motivoNoAplicable {
    if (aplicable) return null;
    if (estado == 'USADO') return 'Este cupón ya fue usado';
    if (estado == 'REEMPLAZADO') {
      return 'Este cupón ya se usó y su saldo restante está en otro cupón';
    }
    if (estado == 'VENCIDO' || vencidoPorFecha) return 'Este cupón está vencido';
    return 'Este cupón no tiene saldo disponible';
  }
}

/// Una venta en la que se usó (parte de) un cupón.
class CanjeCupon {
  final String ventaFolio;
  final DateTime? fecha;
  final double monto;

  const CanjeCupon({required this.ventaFolio, this.fecha, required this.monto});

  factory CanjeCupon.fromJson(Map<String, dynamic> json) => CanjeCupon(
        ventaFolio: json['ventaFolio'] as String? ?? '',
        fecha: json['fecha'] != null ? DateTime.tryParse(json['fecha'].toString())?.toLocal() : null,
        monto: double.parse((json['monto'] ?? 0).toString()),
      );
}

/// Cupón tal como lo ve la tienda en su lista: de quién es, cuánto queda y si ya se canjeó.
class CuponLista {
  final String codigo;
  final String clienteNombre;
  final String clienteTelefono;
  final double montoInicial;
  final double saldo;

  /// ACTIVO | USADO | REEMPLAZADO | VENCIDO
  final String estado;
  final DateTime? vence;
  final DateTime? createdAt;
  final DateTime? notificadoEn;

  /// Folio del apartado que lo originó, si vino de uno.
  final String? apartadoFolio;

  /// Código del cupón nuevo con el saldo que sobró cuando este se usó solo en parte.
  final String? reemplazadoPor;
  final List<CanjeCupon> canjes;

  const CuponLista({
    required this.codigo,
    required this.clienteNombre,
    required this.clienteTelefono,
    required this.montoInicial,
    required this.saldo,
    required this.estado,
    this.vence,
    this.createdAt,
    this.notificadoEn,
    this.apartadoFolio,
    this.reemplazadoPor,
    this.canjes = const [],
  });

  factory CuponLista.fromJson(Map<String, dynamic> json) {
    DateTime? fecha(String k) =>
        json[k] != null ? DateTime.tryParse(json[k].toString())?.toLocal() : null;
    return CuponLista(
      codigo: json['codigo'] as String,
      clienteNombre: json['clienteNombre'] as String? ?? '',
      clienteTelefono: json['clienteTelefono'] as String? ?? '',
      montoInicial: double.parse((json['montoInicial'] ?? 0).toString()),
      saldo: double.parse((json['saldo'] ?? 0).toString()),
      estado: (json['estado'] as String? ?? 'ACTIVO').toUpperCase(),
      vence: fecha('vence'),
      createdAt: fecha('createdAt'),
      notificadoEn: fecha('notificadoEn'),
      apartadoFolio: json['apartadoFolio'] as String?,
      reemplazadoPor: json['reemplazadoPor'] as String?,
      canjes: ((json['canjes'] as List?) ?? const [])
          .map((c) => CanjeCupon.fromJson(Map<String, dynamic>.from(c as Map)))
          .toList(),
    );
  }

  /// Lo que se ve en la etiqueta: Disponible, Canjeado, Canjeado parcial o Vencido.
  String get etiqueta {
    switch (estado) {
      case 'USADO':
        return 'CANJEADO';
      case 'REEMPLAZADO':
        return 'CANJEADO PARCIAL';
      case 'VENCIDO':
        return 'VENCIDO';
      default:
        return 'DISPONIBLE';
    }
  }

  bool get disponible => estado == 'ACTIVO';
  double get canjeado => canjes.fold<double>(0, (s, c) => s + c.monto);
}

class CuponPage {
  final List<CuponLista> data;
  final int total;
  final int page;
  final int totalPages;

  /// Cupones de toda la tienda por estado (no solo de esta página).
  final Map<String, int> resumen;

  /// Dinero que la tienda debe en cupones disponibles.
  final double saldoActivo;

  const CuponPage({
    required this.data,
    required this.total,
    required this.page,
    required this.totalPages,
    required this.resumen,
    required this.saldoActivo,
  });

  factory CuponPage.fromJson(Map<String, dynamic> json) => CuponPage(
        data: (json['data'] as List)
            .map((c) => CuponLista.fromJson(Map<String, dynamic>.from(c as Map)))
            .toList(),
        total: json['total'] as int? ?? 0,
        page: json['page'] as int? ?? 1,
        totalPages: json['totalPages'] as int? ?? 1,
        resumen: ((json['resumen'] as Map?) ?? const {})
            .map((k, v) => MapEntry(k.toString(), int.parse(v.toString()))),
        saldoActivo: double.parse((json['saldoActivo'] ?? 0).toString()),
      );
}
