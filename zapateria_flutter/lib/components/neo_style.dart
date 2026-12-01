// Sistema visual: azul institucional sobre blanco, formal y sobrio. Bordes finos de 1px,
// esquinas pequeñas, sin sombras duras. Ver DESIGN.md.
//
// Nota: los nombres "Neo*" son históricos (del estilo anterior) y se conservan para no
// renombrar medio proyecto; ya no tienen nada de neobrutalista.
import 'package:flutter/material.dart';

class NeoColors {
  // Modo claro
  static const Color inkLight = Color(0xFF0F2342); // texto principal: azul marino
  static const Color paperLight = Color(0xFFFFFFFF); // superficies
  static const Color bgLight = Color(0xFFF3F6FB); // fondo de página: gris azulado muy claro
  static const Color borderLight = Color(0xFFD5DEEC); // bordes y divisores
  static const Color mutedLight = Color(0xFF5B6B85); // texto secundario
  static const Color accentSoftLight = Color(0xFFE6EEFB); // fondos tenues de azul

  // Modo oscuro
  static const Color inkDark = Color(0xFFE8EEF9);
  static const Color paperDark = Color(0xFF121C30);
  static const Color bgDark = Color(0xFF0B1322);
  static const Color borderDark = Color(0xFF273752);
  static const Color mutedDark = Color(0xFF9AA9C2);
  static const Color accentSoftDark = Color(0xFF1B2B4A);

  // Acento único: el azul de la marca. Igual en ambos temas; el texto sobre él es blanco.
  static const Color accent = Color(0xFF1E56B8);
  static const Color onAccent = Color(0xFFFFFFFF);
}

/// Colores del sistema resueltos para el brillo actual.
class NeoTheme {
  final Color ink;
  final Color paper;
  final Color bg;
  final Color border;
  final Color muted;
  final Color accentSoft;
  const NeoTheme({
    required this.ink,
    required this.paper,
    required this.bg,
    required this.border,
    required this.muted,
    required this.accentSoft,
  });

  Color get accent => NeoColors.accent;
  Color get onAccent => NeoColors.onAccent;

  factory NeoTheme.of(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return NeoTheme(
      ink: dark ? NeoColors.inkDark : NeoColors.inkLight,
      paper: dark ? NeoColors.paperDark : NeoColors.paperLight,
      bg: dark ? NeoColors.bgDark : NeoColors.bgLight,
      border: dark ? NeoColors.borderDark : NeoColors.borderLight,
      muted: dark ? NeoColors.mutedDark : NeoColors.mutedLight,
      accentSoft: dark ? NeoColors.accentSoftDark : NeoColors.accentSoftLight,
    );
  }
}

/// Tarjeta plana: fondo blanco, borde fino y esquinas pequeñas. La elevación la da solo el
/// borde (sin sombra), para que se vea limpia y formal.
BoxDecoration neoCardDecoration(BuildContext context, {double radius = 10, Color? color}) {
  final t = NeoTheme.of(context);
  return BoxDecoration(
    color: color ?? t.paper,
    borderRadius: BorderRadius.circular(radius),
    border: Border.all(color: t.border, width: 1),
  );
}

/// Contenedor base de la app (tarjetas de listas, formularios, resúmenes).
class NeoCard extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry margin;
  final EdgeInsetsGeometry padding;
  final double radius;
  final Color? color;
  final Clip clipBehavior;

  const NeoCard({
    super.key,
    required this.child,
    this.margin = EdgeInsets.zero,
    this.padding = const EdgeInsets.all(12),
    this.radius = 10,
    this.color,
    this.clipBehavior = Clip.none,
  });

  @override
  Widget build(BuildContext context) {
    // Material (transparente) por dentro del Container decorado: sin esto, un ListTile/InkWell
    // hijo (ej. ExpansionTile) busca un ancestro Material para pintar su ripple y lo encuentra
    // fuera de esta caja; el fondo opaco del Container lo tapa y el ripple queda invisible.
    final content = Material(
      type: MaterialType.transparency,
      child: clipBehavior == Clip.none ? Padding(padding: padding, child: child) : child,
    );
    return Container(
      margin: margin,
      clipBehavior: clipBehavior,
      decoration: neoCardDecoration(context, radius: radius, color: color),
      child: content,
    );
  }
}

/// Botón cuadrado pequeño con borde fino, para acciones secundarias dentro de tarjetas.
class NeoIconButton extends StatelessWidget {
  final IconData icon;
  final VoidCallback? onTap;
  final Color? iconColor;
  final String? tooltip;
  final double size;

  const NeoIconButton({
    super.key,
    required this.icon,
    this.onTap,
    this.iconColor,
    this.tooltip,
    this.size = 40,
  });

  @override
  Widget build(BuildContext context) {
    final t = NeoTheme.of(context);
    final button = Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: t.paper,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: t.border, width: 1),
      ),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(8),
          onTap: onTap,
          child: Icon(icon, size: size * 0.5, color: iconColor ?? t.accent),
        ),
      ),
    );
    return tooltip == null ? button : Tooltip(message: tooltip!, child: button);
  }
}

/// Bottom pagination bar — bordered page chips, selected page filled with
/// [NeoColors.accent] and a small hard shadow. `page` and `onPageChanged`
/// are 0-indexed. Shared by any list screen with server- or client-side
/// pagination (Zapatos, Ventas, ...).
class NeoPaginator extends StatelessWidget {
  final int page;
  final int totalPages;
  final ValueChanged<int> onPageChanged;

  const NeoPaginator({
    super.key,
    required this.page,
    required this.totalPages,
    required this.onPageChanged,
  });

  List<int> _buildPageNumbers() {
    if (totalPages <= 7) return List.generate(totalPages, (i) => i);
    final result = <int>[];
    result.add(0);
    if (page > 2) result.add(-1);
    for (int i = (page - 1).clamp(1, totalPages - 2);
         i <= (page + 1).clamp(1, totalPages - 2);
         i++) {
      result.add(i);
    }
    if (page < totalPages - 3) result.add(-1);
    result.add(totalPages - 1);
    return result;
  }

  @override
  Widget build(BuildContext context) {
    final t = NeoTheme.of(context);
    final pages = _buildPageNumbers();
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 16),
      decoration: BoxDecoration(
        color: t.paper,
        border: Border(top: BorderSide(color: t.border, width: 1)),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          _NeoPageButton(
            icon: Icons.chevron_left,
            enabled: page > 0,
            onTap: () => onPageChanged(page - 1),
          ),
          const SizedBox(width: 4),
          ...pages.map((p) => p == -1
              ? const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 4),
                  child: Text('…', style: TextStyle(fontSize: 14)),
                )
              : _NeoPageButton(
                  label: '${p + 1}',
                  selected: p == page,
                  onTap: () => onPageChanged(p),
                )),
          const SizedBox(width: 4),
          _NeoPageButton(
            icon: Icons.chevron_right,
            enabled: page < totalPages - 1,
            onTap: () => onPageChanged(page + 1),
          ),
        ],
      ),
    );
  }
}

class _NeoPageButton extends StatelessWidget {
  final String? label;
  final IconData? icon;
  final bool selected;
  final bool enabled;
  final VoidCallback onTap;

  const _NeoPageButton({
    this.label,
    this.icon,
    this.selected = false,
    this.enabled = true,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final t = NeoTheme.of(context);
    final borderColor = enabled ? t.border : t.border.withValues(alpha: 0.6);
    final fg = selected ? t.onAccent : (enabled ? t.ink : t.muted.withValues(alpha: 0.5));
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 3),
      child: SizedBox(
        width: 36,
        height: 36,
        child: Container(
          decoration: BoxDecoration(
            color: selected ? t.accent : t.paper,
            borderRadius: BorderRadius.circular(8),
            border: Border.all(color: selected ? t.accent : borderColor, width: 1),
          ),
          child: Material(
            color: Colors.transparent,
            child: InkWell(
              borderRadius: BorderRadius.circular(8),
              onTap: enabled ? onTap : null,
              child: Center(
                child: icon != null
                    ? Icon(icon, size: 18, color: fg)
                    : Text(
                        label!,
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                          color: fg,
                        ),
                      ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
