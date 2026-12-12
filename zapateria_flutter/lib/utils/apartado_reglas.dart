import 'package:zapateria_flutter/config/business_config.dart';

/// Reglas de apartados. Misma lógica que `zapateria-backend/src/apartado/reglas.ts`.

/// Monto mínimo que hay que abonar para extender el apartado: el 50% del saldo
/// (antes del abono), redondeado HACIA ARRIBA a centavos.
double montoParaExtender(double saldo) {
  if (saldo <= 0) return 0;
  final centavos = (saldo * 100).round();
  final minimo = (centavos * kPorcentajeExtension - 1e-9).ceil();
  return minimo / 100;
}

/// Convierte un porcentaje del total (ej. 10 = 10%) a pesos, redondeado
/// HACIA ARRIBA a centavos.
double porcentajeAMonto(double total, double porcentaje) {
  if (total <= 0 || porcentaje <= 0) return 0;
  final centavos = (total * 100).round();
  final monto = (centavos * porcentaje / 100 - 1e-9).ceil();
  return monto / 100;
}
