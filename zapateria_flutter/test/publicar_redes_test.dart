import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zapateria_flutter/components/publicar_redes.dart';
import 'package:zapateria_flutter/services/publicacion_service.dart';

PublicacionDetalle _detalle(String estado, Map<String, dynamic> redes) => PublicacionDetalle.fromJson({
      'id': 'p',
      'zapatoId': 'z',
      'zapatoNombre': 'Bota',
      'estado': estado,
      'titulo': 'Bota',
      'descripcion': 'x',
      'precio': 100,
      'ficha': {'stock': 1, 'precios': []},
      'redes': redes,
      'redesDisponibles': {'facebook': true, 'instagram': true},
    });

Future<void> _mostrar(WidgetTester t, PublicacionDetalle p) => t.pumpWidget(MaterialApp(
      home: Scaffold(
        body: SingleChildScrollView(
          child: PublicarRedes(publicacion: p, guardar: () async => p, alCambiar: (_) {}, alRevisar: () {}),
        ),
      ),
    ));

void main() {
  testWidgets('lo ya publicado sale marcado y no se puede volver a elegir', (t) async {
    await _mostrar(t, _detalle('revisada', {
      'facebook': {'url': 'https://fb/x'}
    }));
    expect(find.text('Página de Facebook · publicado'), findsOneWidget);
    expect(find.byIcon(Icons.check_box), findsOneWidget);
    // Solo queda una casilla: la de Instagram, sin marcar.
    final casillas = t.widgetList<CheckboxListTile>(find.byType(CheckboxListTile)).toList();
    expect(casillas, hasLength(1));
    expect(casillas.single.value, isFalse);
    expect(find.text('Elige dónde publicar'), findsOneWidget);
    expect(find.text('Bajar'), findsOneWidget);
  });

  testWidgets('publicado en las dos: no hay botón de publicar y sí el de urgencia', (t) async {
    await _mostrar(t, _detalle('revisada', {
      'facebook': {'url': ''},
      'instagram': {'url': ''}
    }));
    expect(find.byType(CheckboxListTile), findsNothing);
    expect(find.text('Publicar ahora'), findsNothing);
    expect(find.text('Bajar de todas (urgencia)'), findsOneWidget);
  });

  testWidgets('un borrador pide revisar ahí mismo y no trae nada marcado', (t) async {
    await _mostrar(t, _detalle('borrador', {}));
    expect(find.text('Ya lo revisé'), findsOneWidget);
    expect(t.widgetList<CheckboxListTile>(find.byType(CheckboxListTile)).every((c) => c.value == false), isTrue);
  });
}
