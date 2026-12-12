import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:zapateria_flutter/models/ticket_data.dart';
import 'package:zapateria_flutter/services/esc_pos.dart';
import 'package:zapateria_flutter/services/ticket_render.dart';

TicketData _apartado({bool extendido = false}) => TicketData(
      folio: 'AP-000123',
      fecha: DateTime(2026, 12, 12, 13, 5),
      items: const [
        TicketItem(
            nombre: 'Sandalia', modelo: '1200', color: 'Negro', talla: 25, cantidad: 1, precioUnitario: 650),
        TicketItem(
            nombre: 'Huarache', modelo: '815', color: 'Miel', talla: 26.5, cantidad: 1, precioUnitario: 480),
      ],
      total: 1130,
      metodoPago: '',
      tipoPrecio: 'PÚBLICO',
      clienteNombre: 'María López',
      clienteTelefono: '4431234567',
      abonos: [TicketAbono(fecha: DateTime(2026, 12, 12, 13, 6), monto: 300, metodoPago: 'Efectivo')],
      saldo: 830,
      vence: DateTime(2027, 1, 11),
      extendido: extendido,
    );

void main() {
  setUpAll(() async {
    await initializeDateFormatting('es_MX');
    TestWidgetsFlutterBinding.ensureInitialized();
    // La fuente de pruebas de Flutter son cuadros; con una real se ve el ticket de verdad.
    final f = File('/System/Library/Fonts/Supplemental/Courier New.ttf');
    final fb = File('/System/Library/Fonts/Supplemental/Courier New Bold.ttf');
    if (f.existsSync() && fb.existsSync()) {
      final loader = FontLoader('monospace')
        ..addFont(Future.value(ByteData.sublistView(f.readAsBytesSync())))
        ..addFont(Future.value(ByteData.sublistView(fb.readAsBytesSync())));
      await loader.load();
    }
  });

  testWidgets('dibuja las dos copias del apartado y las guarda si TICKET_OUT está definido',
      (tester) async {
    await tester.runAsync(() async {
      for (final ext in [false, true]) {
        for (final c in TicketCopia.values) {
          final bmp = await TicketRender.dibujar(_apartado(extendido: ext), copia: c);
          expect(bmp.width, 576);
          expect(bmp.height, greaterThan(300));
          expect(bmp.bits.where((b) => b == 1).length, greaterThan(1000));
          final out = Platform.environment['TICKET_OUT'];
          if (out != null) {
            File('$out/ticket_${c.name}${ext ? '_extendido' : ''}.png')
                .writeAsBytesSync(await bmp.toPng());
          }
        }
      }
    });
  });

  test('línea de extensión: monto si no está extendido, último plazo si ya lo está', () {
    // saldo 830 -> 50% = 415.00
    expect(_apartado().lineaExtension, 'Para extender 1 semana: abonar \$415.00');
    expect(_apartado(extendido: true).lineaExtension, 'Plazo extendido: último plazo');
    expect(_apartado().abonarParaExtender, 415.0);
    expect(_apartado(extendido: true).abonarParaExtender, isNull);
  });

  test('rasterImage empaqueta 8 puntos por byte y parte en bandas de 128 filas', () {
    const w = 16, h = 130;
    final bits = Uint8List(w * h)..[0] = 1..[15] = 1; // primera fila: extremos negros
    final b = EscPos.rasterImage(bits, w, h);
    expect(b.sublist(0, 8), [0x1D, 0x76, 0x30, 0x00, 2, 0, 128, 0]);
    expect(b[8], 0x80); // primer punto
    expect(b[9], 0x01); // último punto de la fila
    // segunda banda: 2 filas
    final segunda = 8 + 128 * 2;
    expect(b.sublist(segunda, segunda + 8), [0x1D, 0x76, 0x30, 0x00, 2, 0, 2, 0]);
    expect(b.length, 8 + 128 * 2 + 8 + 2 * 2);
  });
}
