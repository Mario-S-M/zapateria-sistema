import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zapateria_flutter/components/caracteristicas_editor.dart';

void main() {
  testWidgets('marca y desmarca características y avisa el cambio',
      (tester) async {
    var sel = <String>['formal'];
    await tester.pumpWidget(MaterialApp(
      home: Scaffold(
        body: StatefulBuilder(
          builder: (context, setState) => SingleChildScrollView(
            child: CaracteristicasEditor(
              seleccion: sel,
              onChanged: (v) => setState(() => sel = v),
            ),
          ),
        ),
      ),
    ));
    expect(find.text('1 marcadas', findRichText: true), findsNothing);
    expect(find.textContaining('1 marcadas'), findsOneWidget);

    await tester.tap(find.byKey(const ValueKey('caracteristica-bano')));
    await tester.pump();
    expect(sel, containsAll(['formal', 'bano']));

    await tester.tap(find.byKey(const ValueKey('caracteristica-formal')));
    await tester.pump();
    expect(sel, ['bano']);
  });

  test('muestra solo lo de uso en la tarjeta, con su nombre', () {
    final uso = caracteristicasDeUso(['plano', 'trabajo', 'nina', 'piel']);
    expect(uso, ['nina', 'trabajo']);
    expect(nombreCaracteristica('bano'), 'Baño / alberca');
  });
}
