import 'package:intl/intl.dart';

String formatPrice(double price) {
  return NumberFormat('#,##0.00', 'es_MX').format(price);
}

String formatCurrency(double price) {
  return NumberFormat.currency(locale: 'es_MX', symbol: '\$ ', decimalDigits: 2).format(price);
}

double parsePrice(dynamic value) {
  if (value == null) return 0.0;
  if (value is double) return value;
  if (value is int) return value.toDouble();
  if (value is String) {
    final clean = value.replaceAll(RegExp(r'[^\d.]'), '');
    return double.tryParse(clean) ?? 0.0;
  }
  return 0.0;
}

/// "$358" si es un monto entero y "$358.50" si no. Para etiquetas compactas (tarjetas de producto).
String formatPesoCorto(double price) {
  final formato = price == price.truncateToDouble()
      ? NumberFormat('#,##0', 'es_MX')
      : NumberFormat('#,##0.00', 'es_MX');
  return '\$${formato.format(price)}';
}
