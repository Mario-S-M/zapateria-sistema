import 'dart:async';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:barcode_widget/barcode_widget.dart' show Barcode, BarcodeBar;
import 'package:flutter/painting.dart';
import 'package:flutter/services.dart' show rootBundle;
import 'package:intl/intl.dart';
import 'package:zapateria_flutter/config/business_config.dart';
import 'package:zapateria_flutter/models/ticket_data.dart';
import 'package:zapateria_flutter/utils/phone_utils.dart';
import 'package:zapateria_flutter/utils/price_utils.dart';

/// El apartado imprime dos tickets: el del cliente y el del negocio (se queda en la tienda,
/// por si el cliente pierde el suyo, y sirve para identificar el par apartado).
enum TicketCopia { cliente, negocio }

/// Ticket ya dibujado, en blanco y negro, listo para la impresora térmica de 80 mm.
class TicketBitmap {
  final int width;
  final int height;

  /// Un byte por punto: 1 = negro, 0 = blanco.
  final Uint8List bits;

  const TicketBitmap(this.width, this.height, this.bits);

  /// PNG para la vista previa en pantalla y la impresión desde el navegador.
  Future<Uint8List> toPng() async {
    final rgba = Uint8List(width * height * 4);
    for (var i = 0; i < width * height; i++) {
      final v = bits[i] != 0 ? 0 : 255;
      rgba[i * 4] = v;
      rgba[i * 4 + 1] = v;
      rgba[i * 4 + 2] = v;
      rgba[i * 4 + 3] = 255;
    }
    final img = await _decodificarPixeles(rgba, width, height);
    final data = await img.toByteData(format: ui.ImageByteFormat.png);
    return data!.buffer.asUint8List();
  }

  static Future<ui.Image> _decodificarPixeles(Uint8List rgba, int w, int h) {
    final c = Completer<ui.Image>();
    ui.decodeImageFromPixels(rgba, w, h, ui.PixelFormat.rgba8888, c.complete);
    return c.future;
  }
}

/// Dibuja el ticket: logo arriba, texto en monoespaciado y, detrás del texto, el papel
/// picado difuminado (puntitos). Si falla cargar los recursos gráficos, dibuja el ticket
/// igual, solo texto: nunca se bloquea una venta por el adorno.
class TicketRender {
  TicketRender._();

  static const int ancho = 576; // 80 mm
  static const double _margen = 14;
  static const double _fuente = 26;
  static const double _densidadFondo = 0.21;

  static Future<TicketBitmap> dibujar(
    TicketData t, {
    TicketCopia copia = TicketCopia.cliente,
  }) async {
    final ui.Image? logo = await _cargarImagen(kLogoTicketAsset);
    final conFondo = copia == TicketCopia.cliente;
    final Uint8List? fondo = conFondo ? await _cargarIntensidadFondo() : null;

    final bloques = copia == TicketCopia.cliente ? _bloquesCliente(t) : _bloquesNegocio(t);

    // ── medir ──
    var y = 16.0;
    final logoAlto = logo?.height.toDouble() ?? 0;
    if (logo != null) y += logoAlto + 10;
    final inicioTexto = y;
    for (final b in bloques) {
      y += b.alto;
    }
    final alto = (y + 36).ceil();

    // ── dibujar primer plano (negro sobre blanco) ──
    final rec = ui.PictureRecorder();
    final canvas = Canvas(rec, Rect.fromLTWH(0, 0, ancho.toDouble(), alto.toDouble()));
    canvas.drawRect(Rect.fromLTWH(0, 0, ancho.toDouble(), alto.toDouble()),
        Paint()..color = const Color(0xFFFFFFFF));
    if (logo != null) {
      canvas.drawImage(logo, Offset((ancho - logo.width) / 2, 16), Paint()..filterQuality = FilterQuality.none);
    }
    var cy = inicioTexto;
    for (final b in bloques) {
      b.dibujar(canvas, cy);
      cy += b.alto;
    }
    final img = await rec.endRecording().toImage(ancho, alto);
    final datos = (await img.toByteData(format: ui.ImageByteFormat.rawRgba))!;
    final rgba = datos.buffer.asUint8List();

    final n = ancho * alto;
    final fg = Uint8List(n);
    for (var i = 0; i < n; i++) {
      fg[i] = rgba[i * 4];
    }
    final bits = Uint8List(n);
    if (fondo == null) {
      for (var i = 0; i < n; i++) {
        if (fg[i] < 140) bits[i] = 1;
      }
    } else {
      _componerConFondo(fg, fondo, alto, inicioTexto - 10, bits);
    }
    return TicketBitmap(ancho, alto, bits);
  }

  // ── fondo difuminado ────────────────────────────────────────────────────────

  static void _componerConFondo(
      Uint8List fg, Uint8List intensidad, int alto, double inicioFondo, Uint8List bits) {
    final w = ancho;
    final fh = intensidad.length ~/ w; // alto del mosaico del fondo

    // Halo blanco alrededor del texto (dilatación de 2 puntos) para que se lea sobre el fondo.
    final tinta = Uint8List(w * alto);
    for (var i = 0; i < w * alto; i++) {
      if (fg[i] < 170) tinta[i] = 1;
    }
    final horiz = Uint8List(w * alto);
    for (var y = 0; y < alto; y++) {
      for (var x = 0; x < w; x++) {
        var hit = 0;
        for (var d = -2; d <= 2 && hit == 0; d++) {
          final xx = x + d;
          if (xx >= 0 && xx < w && tinta[y * w + xx] != 0) hit = 1;
        }
        horiz[y * w + x] = hit;
      }
    }
    final halo = Uint8List(w * alto);
    for (var y = 0; y < alto; y++) {
      for (var x = 0; x < w; x++) {
        var hit = 0;
        for (var d = -2; d <= 2 && hit == 0; d++) {
          final yy = y + d;
          if (yy >= 0 && yy < alto && horiz[yy * w + x] != 0) hit = 1;
        }
        halo[y * w + x] = hit;
      }
    }

    // Gris del fondo: más tenue arriba y abajo; mosaico en espejo para cubrir tickets largos.
    final gris = Float32List(w * alto);
    for (var y = 0; y < alto; y++) {
      final sube = ((y - inicioFondo) / 140).clamp(0.0, 1.0);
      final baja = ((alto - 60 - y) / 160).clamp(0.0, 1.0);
      var fy = y % (2 * fh);
      if (fy >= fh) fy = 2 * fh - 1 - fy;
      for (var x = 0; x < w; x++) {
        final i = y * w + x;
        if (halo[i] != 0) {
          gris[i] = 255;
        } else {
          final inten = intensidad[fy * w + x] / 255.0;
          gris[i] = 255 - 255 * _densidadFondo * sube * baja * inten;
        }
      }
    }

    // Floyd–Steinberg: tonos de gris -> puntitos.
    for (var y = 0; y < alto; y++) {
      for (var x = 0; x < w; x++) {
        final i = y * w + x;
        final viejo = gris[i];
        final nuevo = viejo < 128 ? 0.0 : 255.0;
        final err = viejo - nuevo;
        if (nuevo == 0) bits[i] = 1;
        if (x + 1 < w) gris[i + 1] += err * 7 / 16;
        if (y + 1 < alto) {
          if (x > 0) gris[i + w - 1] += err * 3 / 16;
          gris[i + w] += err * 5 / 16;
          if (x + 1 < w) gris[i + w + 1] += err * 1 / 16;
        }
      }
    }
    // Texto y logo siempre en negro firme.
    for (var i = 0; i < w * alto; i++) {
      if (fg[i] < 140) bits[i] = 1;
    }
  }

  static Future<ui.Image?> _cargarImagen(String asset) async {
    try {
      final bytes = (await rootBundle.load(asset)).buffer.asUint8List();
      final codec = await ui.instantiateImageCodec(bytes);
      return (await codec.getNextFrame()).image;
    } catch (_) {
      return null;
    }
  }

  static Uint8List? _intensidadCache;

  /// Canal rojo del PNG del fondo: 0 = sin tinta, 255 = tinta máxima.
  static Future<Uint8List?> _cargarIntensidadFondo() async {
    if (_intensidadCache != null) return _intensidadCache;
    final img = await _cargarImagen(kFondoTicketAsset);
    if (img == null || img.width != ancho) return null;
    final d = await img.toByteData(format: ui.ImageByteFormat.rawRgba);
    if (d == null) return null;
    final rgba = d.buffer.asUint8List();
    final out = Uint8List(img.width * img.height);
    for (var i = 0; i < out.length; i++) {
      out[i] = rgba[i * 4];
    }
    return _intensidadCache = out;
  }

  // ── contenido ───────────────────────────────────────────────────────────────

  static const _raya = '--------------------------------';

  static String _talla(double v) => v % 1 == 0 ? v.toInt().toString() : v.toString();

  static String _par(String izq, String der, {int cols = 32}) {
    final gap = cols - izq.length - der.length;
    return '$izq${' ' * (gap > 0 ? gap : 1)}$der';
  }

  static List<_Bloque> _bloquesCliente(TicketData t) {
    final b = <_Bloque>[];
    final fecha = DateFormat('dd/MM/yyyy  HH:mm', 'es_MX').format(t.fecha);
    final abonado = t.abonos?.fold<double>(0, (s, a) => s + a.monto) ?? 0;

    b.add(_Texto(kBusinessAddr1, centro: true));
    b.add(_Texto(kBusinessAddr2, centro: true));
    b.add(_Texto('RFC: $kBusinessRFC', centro: true));
    b.add(_Texto('WhatsApp: $kBusinessWhatsApp', centro: true));
    b.add(_Texto(_raya, centro: true));
    b.add(_Texto(t.esApartado ? 'TICKET DE APARTADO' : 'TICKET DE COMPRA',
        centro: true, negrita: true, tam: 30));
    b.add(_Texto(_raya, centro: true));
    b.add(_Texto('Folio: ${t.folio}', centro: true));
    b.add(_Texto('Fecha: $fecha', centro: true));
    if (t.clienteNombre != null && t.clienteNombre!.isNotEmpty) {
      b.add(_Texto('Cliente: ${t.clienteNombre}', centro: true));
    }
    if (t.clienteTelefono != null && t.clienteTelefono!.isNotEmpty) {
      b.add(_Texto('Tel: ${formatTelefono(t.clienteTelefono!)}', centro: true));
    }
    if (t.esApartado && t.vence != null) {
      b.add(_Texto('VENCE: ${DateFormat('dd/MM/yyyy', 'es_MX').format(t.vence!)}',
          centro: true, negrita: true, tam: 30));
      final ext = t.lineaExtension;
      if (ext != null) b.add(_Texto(ext, centro: true, tam: 25));
    }
    b.add(_Texto(_raya));

    for (final i in t.items) {
      final modelo = i.modelo.isNotEmpty ? '  mod. ${i.modelo}' : '';
      b.add(_Texto('${i.nombre.toUpperCase()}$modelo', negrita: true));
      final ct = [
        if (i.color != null) i.color!,
        if (i.talla != null) 'T.${_talla(i.talla!)}',
      ].join('  ');
      if (ct.isNotEmpty) b.add(_Texto('  $ct'));
      b.add(_Texto(_par('  ${i.cantidad} x \$${formatPrice(i.precioUnitario)}',
          '\$${formatPrice(i.subtotal)}')));
    }

    b.add(_Texto(_raya));
    b.add(_Texto(_par('TOTAL:', '\$${formatPrice(t.total)}'), negrita: true));

    if (t.esApartado) {
      b.add(_Texto(_raya));
      b.add(_Texto('ABONOS', negrita: true));
      var n = 1;
      for (final a in t.abonos!) {
        final f = DateFormat('dd/MM/yy HH:mm', 'es_MX').format(a.fecha);
        b.add(_Texto(_par('$n. $f', '\$${formatPrice(a.monto)}')));
        b.add(_Texto('   ${a.metodoPago}'));
        n++;
      }
      if (t.abonos!.isEmpty) b.add(_Texto('  (sin abonos)'));
      b.add(_Texto(_raya));
      b.add(_Texto(_par('ABONADO:', '\$${formatPrice(abonado)}')));
      b.add(_Texto(_par('SALDO:', '\$${formatPrice(t.saldo ?? (t.total - abonado))}'),
          negrita: true));
    } else {
      b.add(_Texto(_raya));
      b.add(_Texto('Pago: ${t.metodoPago}'));
      if (t.montoCupon != null && t.montoCupon! > 0) {
        b.add(_Texto(_par('  Cupón:', '-\$${formatPrice(t.montoCupon!)}')));
        if (t.cuponSaldoRestante != null && t.cuponSaldoRestante! > 0) {
          b.add(_Texto('  Su saldo restante le llega por WhatsApp'));
        }
      }
      if (t.montoTarjeta != null && t.montoTarjeta! > 0) {
        b.add(_Texto('  Tarjeta:   \$${formatPrice(t.montoTarjeta!)}'));
      }
      if (t.montoRecibido != null && t.montoRecibido! > 0) {
        b.add(_Texto('  Recibido:  \$${formatPrice(t.montoRecibido!)}'));
      }
      if (t.cambio != null && t.cambio! >= 0) {
        b.add(_Texto('  Cambio:    \$${formatPrice(t.cambio!)}'));
      }
    }
    if (t.inversionistaNombre != null) b.add(_Texto('Cuenta: ${t.inversionistaNombre}'));

    b.add(_Texto(_raya, centro: true));
    b.add(_CodigoBarras(t.folio));
    b.add(_Texto(_raya, centro: true));
    for (final l in (t.esApartado ? kApartadoPolicy : kTicketPolicy)) {
      b.add(_Texto(l, centro: true, tam: 25));
    }
    b.add(_Texto(_raya, centro: true));
    b.add(_Texto(t.esApartado ? 'Gracias por su preferencia!' : 'Gracias por su compra!',
        centro: true, negrita: true));
    b.add(_Texto('* No es comprobante fiscal', centro: true, tam: 24));
    b.add(_Texto('  ni documento legal.', centro: true, tam: 24));
    return b;
  }

  /// Copia del negocio: se guarda con el par apartado. Datos grandes para identificarlo
  /// de un vistazo y espacio para la firma de quien lo recoge. Sin fondo, para imprimir rápido.
  static List<_Bloque> _bloquesNegocio(TicketData t) {
    final b = <_Bloque>[];
    final fecha = DateFormat('dd/MM/yyyy  HH:mm', 'es_MX').format(t.fecha);
    final abonado = t.abonos?.fold<double>(0, (s, a) => s + a.monto) ?? 0;

    b.add(_Texto('==== COPIA DEL NEGOCIO ====', centro: true, negrita: true, tam: 28));
    b.add(_Texto('Guardar con el par apartado', centro: true, tam: 24));
    b.add(_Texto(_raya, centro: true));
    b.add(_Texto('FOLIO', centro: true, tam: 24));
    b.add(_Texto(t.folio, centro: true, negrita: true, tam: 44));
    if (t.clienteNombre != null && t.clienteNombre!.isNotEmpty) {
      b.add(_Texto(t.clienteNombre!, centro: true, negrita: true, tam: 32));
    }
    if (t.clienteTelefono != null && t.clienteTelefono!.isNotEmpty) {
      b.add(_Texto('Tel: ${formatTelefono(t.clienteTelefono!)}', centro: true, tam: 30));
    }
    b.add(_Texto('Apartado: $fecha', centro: true));
    if (t.vence != null) {
      b.add(_Texto('VENCE: ${DateFormat('dd/MM/yyyy', 'es_MX').format(t.vence!)}',
          centro: true, negrita: true, tam: 32));
      final ext = t.lineaExtension;
      if (ext != null) b.add(_Texto(ext, centro: true, tam: 26));
    }
    b.add(_Texto(_raya, centro: true));
    for (final i in t.items) {
      b.add(_Texto('${i.nombre.toUpperCase()}${i.modelo.isNotEmpty ? '  mod. ${i.modelo}' : ''}',
          negrita: true, tam: 30));
      final ct = [
        if (i.color != null) i.color!,
        if (i.talla != null) 'Talla ${_talla(i.talla!)}',
      ].join('   ');
      if (ct.isNotEmpty) b.add(_Texto('  $ct', negrita: true, tam: 34));
      if (i.cantidad > 1) b.add(_Texto('  Cantidad: ${i.cantidad}'));
    }
    b.add(_Texto(_raya, centro: true));
    b.add(_Texto(_par('TOTAL:', '\$${formatPrice(t.total)}')));
    b.add(_Texto(_par('ABONADO:', '\$${formatPrice(abonado)}')));
    b.add(_Texto(_par('SALDO:', '\$${formatPrice(t.saldo ?? (t.total - abonado))}', cols: 27),
        negrita: true, tam: 32));
    b.add(_Texto(_raya, centro: true));
    b.add(_CodigoBarras(t.folio));
    b.add(_Espacio(26));
    b.add(_Texto('Recibí de conformidad:', tam: 24));
    b.add(_Espacio(40));
    b.add(_Texto('________________________________', tam: 24));
    b.add(_Texto('Firma y fecha', centro: true, tam: 22));
    return b;
  }
}

// ── bloques de dibujo ─────────────────────────────────────────────────────────

abstract class _Bloque {
  double get alto;
  void dibujar(Canvas c, double y);
}

class _Espacio extends _Bloque {
  final double h;
  _Espacio(this.h);
  @override
  double get alto => h;
  @override
  void dibujar(Canvas c, double y) {}
}

class _Texto extends _Bloque {
  late final TextPainter _p;
  final bool centro;

  _Texto(String texto, {this.centro = false, bool negrita = false, double tam = TicketRender._fuente}) {
    _p = TextPainter(
      text: TextSpan(
        text: texto,
        style: TextStyle(
          fontFamily: 'monospace',
          fontFamilyFallback: const ['Courier New', 'Courier', 'Roboto Mono'],
          fontSize: tam,
          height: 1.18,
          color: const Color(0xFF000000),
          fontWeight: negrita ? FontWeight.w800 : FontWeight.w500,
        ),
      ),
      textAlign: centro ? TextAlign.center : TextAlign.left,
      textDirection: ui.TextDirection.ltr,
    )..layout(minWidth: TicketRender.ancho - 2 * TicketRender._margen, maxWidth: TicketRender.ancho - 2 * TicketRender._margen);
  }

  @override
  double get alto => _p.height + 2;

  @override
  void dibujar(Canvas c, double y) => _p.paint(c, Offset(TicketRender._margen, y));
}

class _CodigoBarras extends _Bloque {
  final String folio;
  _CodigoBarras(this.folio);

  @override
  double get alto => 110;

  @override
  void dibujar(Canvas c, double y) {
    const ancho = 480.0;
    final x0 = (TicketRender.ancho - ancho) / 2;
    final pintura = Paint()..color = const Color(0xFF000000);
    for (final e in Barcode.code128().make(folio, width: ancho, height: 80, drawText: false)) {
      if (e is BarcodeBar && e.black) {
        c.drawRect(Rect.fromLTWH(x0 + e.left, y + 4 + e.top, e.width, e.height), pintura);
      }
    }
    final p = TextPainter(
      text: TextSpan(
          text: folio,
          style: const TextStyle(
              fontFamily: 'monospace', fontSize: 22, color: Color(0xFF000000))),
      textDirection: ui.TextDirection.ltr,
    )..layout();
    p.paint(c, Offset((TicketRender.ancho - p.width) / 2, y + 86));
  }
}
