import 'dart:convert' show base64Encode;
import 'dart:js_interop';
import 'package:barcode_widget/barcode_widget.dart' show Barcode;
import 'package:intl/intl.dart';
import 'package:zapateria_flutter/config/business_config.dart';
import 'package:zapateria_flutter/models/ticket_data.dart';
import 'package:zapateria_flutter/services/etiqueta_bytes.dart';
import 'package:zapateria_flutter/services/ticket_render.dart';
import 'package:zapateria_flutter/utils/price_utils.dart';
import 'package:zapateria_flutter/utils/phone_utils.dart';

@JS('flutterPrintTicket')
external void _flutterPrintTicket(String htmlContent);

class WebPrintService {
  /// Imprime el ticket como imagen (la misma que sale por Bluetooth). El apartado saca dos
  /// páginas: copia del cliente y copia del negocio. Si el dibujo falla, imprime solo texto.
  static Future<void> printTicketWeb(TicketData ticket) async {
    try {
      final copias = ticket.esApartado
          ? [TicketCopia.cliente, TicketCopia.negocio]
          : [TicketCopia.cliente];
      final imagenes = <String>[];
      for (final c in copias) {
        final png = await (await TicketRender.dibujar(ticket, copia: c)).toPng();
        imagenes.add('data:image/png;base64,${base64Encode(png)}');
      }
      _flutterPrintTicket(_buildImagenesHtml(imagenes));
    } catch (_) {
      _flutterPrintTicket(_buildFullHtml(ticket));
    }
  }

  static String _buildImagenesHtml(List<String> imagenes) {
    final sb = StringBuffer('''<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
  @page { size: 80mm auto; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 0; width: 80mm; }
  img { display: block; width: 80mm; height: auto; image-rendering: pixelated; page-break-after: always; }
  img:last-child { page-break-after: auto; }
</style>
</head>
<body>
''');
    for (final src in imagenes) {
      sb.write('<img src="$src">\n');
    }
    sb.write('</body></html>');
    return sb.toString();
  }

  /// Etiquetas de un calzado (producto · modelo y código de barras, sin precio) para la
  /// impresora térmica de 80 mm desde el navegador: una etiqueta por página.
  static void printEtiquetasWeb({
    required String nombre,
    required String modelo,
    required String codigo,
    int copias = 1,
  }) {
    _flutterPrintTicket(_buildEtiquetasHtml(nombre, modelo, codigo, copias));
  }

  static String _buildEtiquetasHtml(String nombre, String modelo, String codigo, int copias) {
    final n = copias < 1 ? 1 : copias;
    final svg = Barcode.code128().toSvg(
      codigo,
      width: 300,
      height: 90,
      fontHeight: 16,
      fontFamily: 'Courier New, monospace',
    );
    final linea = _e(EtiquetaBytes.lineaProducto(nombre, modelo));
    final sb = StringBuffer();
    sb.write('''<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
  @page { size: 80mm auto; margin: 3mm; }
  * { box-sizing: border-box; }
  body { font-family: 'Courier New', Courier, monospace; width: 72mm; margin: 0; padding: 0; color: #000; }
  .et { text-align: center; padding: 1mm 0 3mm; page-break-after: always; }
  .et:last-child { page-break-after: auto; }
  .t { font-size: 11pt; font-weight: bold; margin: 0 0 1mm; }
  svg { width: 66mm; height: auto; }
</style>
</head>
<body>
''');
    for (var i = 0; i < n; i++) {
      sb.write('<div class="et"><p class="t">$linea</p>$svg</div>\n');
    }
    sb.write('</body></html>');
    return sb.toString();
  }

  static String _buildFullHtml(TicketData ticket) {
    final dateStr =
        DateFormat('dd/MM/yyyy  HH:mm', 'es_MX').format(ticket.fecha);
    final sb = StringBuffer();

    sb.write('''<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
  @page { size: 80mm auto; margin: 3mm; }
  * { box-sizing: border-box; }
  body {
    font-family: 'Courier New', Courier, monospace;
    font-size: 9pt;
    width: 72mm;
    margin: 0;
    padding: 0;
    color: #000;
  }
  p { margin: 1px 0; padding: 0; }
  .center { text-align: center; }
  .bold { font-weight: bold; }
  .small { font-size: 8pt; }
  .indent { padding-left: 8px; }
  .row { display: flex; justify-content: space-between; }
  hr { border: none; border-top: 1px dashed #000; margin: 3px 0; }
  .folio-code { text-align: center; letter-spacing: 3px; font-size: 13pt; margin: 4px 0; }
</style>
</head>
<body>
''');

    // Header
    if (ticket.esApartado) {
      sb.write('<p class="center bold">TICKET DE APARTADO</p>\n');
    }
    sb.write('<p class="center bold">${_e(kBusinessName)}</p>\n');
    sb.write('<p class="center">${_e(kBusinessAddr1)}</p>\n');
    sb.write('<p class="center">${_e(kBusinessAddr2)}</p>\n');
    sb.write('<p class="center">RFC: ${_e(kBusinessRFC)}</p>\n');
    sb.write('<p class="center">WhatsApp: ${_e(kBusinessWhatsApp)}</p>\n');
    sb.write('<hr>\n');

    // Folio + fecha
    sb.write('<p>TICKET: ${_e(ticket.folio)}</p>\n');
    sb.write('<p>Fecha: ${_e(dateStr)}</p>\n');
    if (ticket.clienteNombre != null && ticket.clienteNombre!.isNotEmpty) {
      sb.write('<p>Cliente: ${_e(ticket.clienteNombre!)}</p>\n');
    }
    if (ticket.clienteTelefono != null && ticket.clienteTelefono!.isNotEmpty) {
      sb.write('<p>Tel: ${_e(formatTelefono(ticket.clienteTelefono!))}</p>\n');
    }
    if (ticket.esApartado && ticket.vence != null) {
      sb.write('<p class="center bold">VENCE: '
          '${_e(DateFormat('dd/MM/yyyy', 'es_MX').format(ticket.vence!))}</p>\n');
      final ext = ticket.lineaExtension;
      if (ext != null) sb.write('<p class="center">${_e(ext)}</p>\n');
    }
    sb.write('<hr>\n');

    // Items
    for (final item in ticket.items) {
      final name = item.nombre.toUpperCase();
      final modelo = item.modelo.isNotEmpty ? '  mod. ${item.modelo}' : '';
      sb.write('<p class="bold">${_e(name)}${_e(modelo)}</p>\n');

      final parts = <String>[];
      if (item.color != null) parts.add(item.color!);
      if (item.talla != null) {
        final t = item.talla! % 1 == 0
            ? item.talla!.toInt().toString()
            : item.talla.toString();
        parts.add('T.$t');
      }
      if (parts.isNotEmpty) {
        sb.write('<p class="indent">${_e(parts.join("  "))}</p>\n');
      }
      sb.write(
        '<p class="indent row">'
        '<span>${item.cantidad} x \$${_e(formatPrice(item.precioUnitario))}</span>'
        '<span>\$${_e(formatPrice(item.subtotal))}</span>'
        '</p>\n',
      );
    }

    // Total
    sb.write('<hr>\n');
    sb.write(
      '<p class="bold row">'
      '<span>TOTAL:</span>'
      '<span>\$${_e(formatPrice(ticket.total))}</span>'
      '</p>\n',
    );

    if (ticket.esApartado) {
      sb.write('<hr>\n<p class="bold">ABONOS</p>\n');
      var n = 1;
      var abonado = 0.0;
      for (final a in ticket.abonos!) {
        abonado += a.monto;
        final f = DateFormat('dd/MM/yy HH:mm', 'es_MX').format(a.fecha);
        sb.write(
          '<p class="indent row">'
          '<span>$n. ${_e(f)} ${_e(a.metodoPago)}</span>'
          '<span>\$${_e(formatPrice(a.monto))}</span>'
          '</p>\n',
        );
        n++;
      }
      sb.write('<hr>\n');
      sb.write(
        '<p class="row"><span>ABONADO:</span>'
        '<span>\$${_e(formatPrice(abonado))}</span></p>\n',
      );
      sb.write(
        '<p class="bold row"><span>SALDO:</span>'
        '<span>\$${_e(formatPrice(ticket.saldo ?? (ticket.total - abonado)))}</span></p>\n',
      );
      if (ticket.inversionistaNombre != null) {
        sb.write('<p>Cuenta: ${_e(ticket.inversionistaNombre!)}</p>\n');
      }
    } else {
      // Pago
      sb.write('<hr>\n');
      sb.write('<p>Pago: ${_e(ticket.metodoPago)}</p>\n');
      if (ticket.montoCupon != null && ticket.montoCupon! > 0) {
        sb.write(
            '<p class="indent">Cupón: -\$${_e(formatPrice(ticket.montoCupon!))}</p>\n');
        if (ticket.cuponSaldoRestante != null && ticket.cuponSaldoRestante! > 0) {
          sb.write('<p class="indent">Su saldo restante le llega por WhatsApp</p>\n');
        }
      }
      if (ticket.montoTarjeta != null && ticket.montoTarjeta! > 0) {
        sb.write(
            '<p class="indent">Tarjeta: \$${_e(formatPrice(ticket.montoTarjeta!))}</p>\n');
      }
      if (ticket.montoRecibido != null && ticket.montoRecibido! > 0) {
        sb.write(
            '<p class="indent">Recibido: \$${_e(formatPrice(ticket.montoRecibido!))}</p>\n');
      }
      if (ticket.cambio != null && ticket.cambio! >= 0) {
        sb.write(
            '<p class="indent">Cambio: \$${_e(formatPrice(ticket.cambio!))}</p>\n');
      }
      if (ticket.inversionistaNombre != null) {
        sb.write('<p>Cuenta: ${_e(ticket.inversionistaNombre!)}</p>\n');
      }
    }

    // Folio as text display
    sb.write('<hr>\n');
    sb.write('<p class="folio-code">${_e(ticket.folio)}</p>\n');

    // Policy
    sb.write('<hr>\n');
    for (final line in (ticket.esApartado ? kApartadoPolicy : kTicketPolicy)) {
      sb.write('<p class="center small">${_e(line)}</p>\n');
    }
    sb.write('<hr>\n');
    sb.write('<p class="center bold">¡Gracias por su compra!</p>\n');

    sb.write('</body></html>');
    return sb.toString();
  }

  static String _e(String s) => s
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
}
