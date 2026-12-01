/// Tallas de un zapato: cada talla entera con su media, **incluida la última**.
///
/// Con tallas 18 a 21 salen 18, 18.5, 19, 19.5, 20, 20.5, 21 y 21.5. Antes había que
/// capturar 22 como talla final solo para que apareciera el 21.5.
List<double> tallasDelZapato(int inicio, int fin) {
  if (fin < inicio) return [];
  final tallas = <double>[];
  for (var t = inicio; t <= fin; t++) {
    tallas.add(t.toDouble());
    tallas.add(t + 0.5);
  }
  return tallas;
}
