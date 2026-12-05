import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:zapateria_flutter/components/neo_style.dart';

class IslandDestino {
  final IconData icon;
  final String label;
  const IslandDestino(this.icon, this.label);
}

/// Opción del menú "Más" que no es una pantalla (p. ej. cerrar sesión).
class IslandAccion {
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  const IslandAccion(this.icon, this.label, this.onTap);
}

/// Barra de navegación inferior para celular, estilo "isla": una cápsula flotante con solo
/// iconos. El destino activo se expande en una píldora azul con su nombre; al cambiar, la
/// píldora se encoge y la nueva se expande (forma y color animados).
///
/// Caben [principales] destinos a la vista; el resto va en el botón "Más".
class IslandNavBar extends StatelessWidget {
  final List<IslandDestino> destinos;
  final int indice;
  final ValueChanged<int> onSelect;
  final int principales;
  final List<IslandAccion> acciones;

  const IslandNavBar({
    super.key,
    required this.destinos,
    required this.indice,
    required this.onSelect,
    this.principales = 5,
    this.acciones = const [],
  });

  static const double _alto = 60;
  static const double _item = 48;
  static const double _padding = 6;
  static const double _anchoSeleccionado = 124;
  static const Duration _duracion = Duration(milliseconds: 320);

  bool get _hayMas => destinos.length > principales || acciones.isNotEmpty;
  int get _slots => _hayMas ? principales + 1 : destinos.length;
  // Ranura activa: el propio destino, o "Más" si el activo está entre los que no caben.
  int get _slotActivo => indice < principales || !_hayMas ? indice : principales;

  void _seleccionar(int i) {
    if (i == indice) return;
    HapticFeedback.selectionClick();
    onSelect(i);
  }

  Future<void> _abrirMas(BuildContext context) async {
    HapticFeedback.selectionClick();
    final t = NeoTheme.of(context);
    final elegido = await showModalBottomSheet<int>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => SafeArea(
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const SizedBox(height: 8),
              for (var i = principales; i < destinos.length; i++)
                ListTile(
                  leading: Icon(destinos[i].icon, color: i == indice ? t.accent : t.muted),
                  title: Text(
                    destinos[i].label,
                    style: TextStyle(
                      fontWeight: i == indice ? FontWeight.w700 : FontWeight.w500,
                      color: i == indice ? t.accent : t.ink,
                    ),
                  ),
                  trailing: i == indice ? Icon(Icons.check, color: t.accent) : null,
                  onTap: () => Navigator.pop(ctx, i),
                ),
              if (acciones.isNotEmpty) const Divider(),
              // Las acciones se devuelven como índices negativos.
              for (var i = 0; i < acciones.length; i++)
                ListTile(
                  leading: Icon(acciones[i].icon, color: Theme.of(ctx).colorScheme.error),
                  title: Text(
                    acciones[i].label,
                    style: TextStyle(fontWeight: FontWeight.w600, color: Theme.of(ctx).colorScheme.error),
                  ),
                  onTap: () => Navigator.pop(ctx, -1 - i),
                ),
              const SizedBox(height: 8),
            ],
          ),
        ),
      ),
    );
    if (elegido == null) return;
    elegido < 0 ? acciones[-1 - elegido].onTap() : _seleccionar(elegido);
  }

  @override
  Widget build(BuildContext context) {
    final oscuro = Theme.of(context).brightness == Brightness.dark;
    final fondo = oscuro ? NeoColors.accentSoftDark : NeoColors.inkLight;
    final slotActivo = _slotActivo;

    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
      child: Container(
        height: _alto,
        padding: const EdgeInsets.symmetric(horizontal: _padding),
        decoration: BoxDecoration(
          color: fondo,
          borderRadius: BorderRadius.circular(_alto / 2),
          border: oscuro ? Border.all(color: NeoColors.borderDark) : null,
        ),
        child: LayoutBuilder(builder: (context, c) {
          final interior = c.maxWidth;
          final resto = _slots - 1;
          final seleccionado =
              resto <= 0 ? interior : (interior - resto * 44).clamp(_item, _anchoSeleccionado).toDouble();
          final normal = resto <= 0 ? 0.0 : (interior - seleccionado) / resto;

          return Row(
            children: List.generate(_slots, (slot) {
              final esMas = _hayMas && slot == principales;
              final activo = slot == slotActivo;
              // Con "Más" activo, la ranura muestra el icono y nombre del destino elegido.
              final dest = esMas
                  ? (indice >= principales ? destinos[indice] : const IslandDestino(Icons.apps_rounded, 'Más'))
                  : destinos[slot];

              return _Ranura(
                icon: dest.icon,
                label: dest.label,
                activo: activo,
                ancho: activo ? seleccionado : normal,
                alto: _item,
                duracion: _duracion,
                onTap: () => esMas ? _abrirMas(context) : _seleccionar(slot),
              );
            }),
          );
        }),
      ),
    );
  }
}

class _Ranura extends StatelessWidget {
  final IconData icon;
  final String label;
  final bool activo;
  final double ancho;
  final double alto;
  final Duration duracion;
  final VoidCallback onTap;

  const _Ranura({
    required this.icon,
    required this.label,
    required this.activo,
    required this.ancho,
    required this.alto,
    required this.duracion,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      selected: activo,
      label: label,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: AnimatedContainer(
          duration: duracion,
          curve: Curves.easeOutCubic,
          width: ancho,
          height: alto,
          decoration: BoxDecoration(
            color: activo ? NeoColors.accent : Colors.transparent,
            borderRadius: BorderRadius.circular(alto / 2),
          ),
          child: Center(
            child: AnimatedSwitcher(
              duration: Duration(milliseconds: (duracion.inMilliseconds * 0.65).round()),
              switchInCurve: Curves.easeOut,
              child: FittedBox(
                key: ValueKey('$activo-$label'),
                fit: BoxFit.scaleDown,
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(icon, size: 24, color: activo ? Colors.white : Colors.white70),
                    if (activo) ...[
                      const SizedBox(width: 6),
                      Text(
                        label,
                        maxLines: 1,
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
