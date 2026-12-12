import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zapateria_flutter/components/apartado_dialogs.dart';
import 'package:zapateria_flutter/utils/apartado_reglas.dart';

void main() {
  group('reglas de apartado', () {
    test('montoParaExtender: 50% hacia arriba a centavos', () {
      expect(montoParaExtender(240), 120.00);
      expect(montoParaExtender(100.01), 50.01);
      expect(montoParaExtender(0.01), 0.01);
      expect(montoParaExtender(0), 0);
    });

    test('porcentajeAMonto: hacia arriba a centavos', () {
      expect(porcentajeAMonto(290, 10), 29.00);
      expect(porcentajeAMonto(100.01, 50), 50.01);
      expect(porcentajeAMonto(333, 10), 33.30);
      expect(porcentajeAMonto(1130, 33), 372.90);
      expect(porcentajeAMonto(100, 0), 0);
    });
  });

  group('formulario de apartado', () {
    testWidgets('abono inicial obligatorio y en % se convierte a pesos', (t) async {
      NuevoApartadoData? resultado;
      await t.pumpWidget(MaterialApp(
        home: Builder(
          builder: (ctx) => Scaffold(
            body: ElevatedButton(
              onPressed: () async => resultado = await showNuevoApartadoDialog(ctx, total: 290),
              child: const Text('abrir'),
            ),
          ),
        ),
      ));
      await t.tap(find.text('abrir'));
      await t.pumpAndSettle();

      expect(find.textContaining('(opcional)'), findsNothing);

      await t.enterText(find.widgetWithText(TextFormField, 'Nombre del cliente *'), 'Ana');
      await t.enterText(find.widgetWithText(TextFormField, 'WhatsApp del cliente *'), '4431234567');

      // Sin abono: no deja guardar.
      await t.tap(find.text('Guardar apartado'));
      await t.pumpAndSettle();
      expect(find.text('Ingresa el abono inicial'), findsOneWidget);
      expect(resultado, isNull);

      // En porcentaje.
      await t.tap(find.text('% Porcentaje'));
      await t.pumpAndSettle();
      await t.enterText(find.widgetWithText(TextFormField, 'Abono inicial (%) *'), '10');
      await t.pumpAndSettle();
      expect(find.text('Equivale a \$29.00'), findsOneWidget);

      await t.tap(find.text('Guardar apartado'));
      await t.pumpAndSettle();
      expect(resultado, isNotNull);
      expect(resultado!.abono, 29.00);
    });

    testWidgets('el abono no puede pasar del total', (t) async {
      await t.pumpWidget(MaterialApp(
        home: Builder(
          builder: (ctx) => Scaffold(
            body: ElevatedButton(
              onPressed: () => showNuevoApartadoDialog(ctx, total: 290),
              child: const Text('abrir'),
            ),
          ),
        ),
      ));
      await t.tap(find.text('abrir'));
      await t.pumpAndSettle();
      await t.enterText(find.widgetWithText(TextFormField, 'Nombre del cliente *'), 'Ana');
      await t.enterText(find.widgetWithText(TextFormField, 'WhatsApp del cliente *'), '4431234567');
      await t.enterText(find.widgetWithText(TextFormField, 'Abono inicial *'), '300');
      await t.tap(find.text('Guardar apartado'));
      await t.pumpAndSettle();
      expect(find.textContaining('No puede ser mayor al total'), findsOneWidget);
    });

    testWidgets('diálogo de abono: mensaje de extensión y último plazo', (t) async {
      for (final ext in [false, true]) {
        await t.pumpWidget(MaterialApp(
          home: Builder(
            builder: (ctx) => Scaffold(
              body: ElevatedButton(
                onPressed: () => showAbonoDialog(ctx, saldo: 240, extendido: ext),
                child: const Text('abrir'),
              ),
            ),
          ),
        ));
        await t.tap(find.text('abrir'));
        await t.pumpAndSettle();
        if (ext) {
          expect(find.text('Ya usó su extensión; este es el último plazo'), findsOneWidget);
        } else {
          expect(find.text('Abona \$120.00 o más y se extiende 1 semana (una sola vez)'), findsOneWidget);
        }
        await t.tap(find.text('Cancelar'));
        await t.pumpAndSettle();
      }
    });
  });
}
