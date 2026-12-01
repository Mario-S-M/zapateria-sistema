import 'package:flutter/material.dart';
import 'package:zapateria_flutter/components/neo_style.dart';

class ThemeProvider with ChangeNotifier {
  bool _isDark = false;

  bool get isDark => _isDark;

  void toggleTheme() {
    _isDark = !_isDark;
    notifyListeners();
  }

  ThemeData get theme => _isDark ? _darkTheme : _lightTheme;

  // Sistema visual formal: azul institucional sobre blanco. Bordes finos de 1px, esquinas
  // pequeñas (8-10px), sin sombras duras, tipografía con pesos 600-700. Un único acento (azul)
  // en ambos temas. Ver DESIGN.md.

  static final _lightTheme = _build(dark: false);
  static final _darkTheme = _build(dark: true);

  static ThemeData _build({required bool dark}) {
    final ink = dark ? NeoColors.inkDark : NeoColors.inkLight;
    final paper = dark ? NeoColors.paperDark : NeoColors.paperLight;
    final bg = dark ? NeoColors.bgDark : NeoColors.bgLight;
    final border = dark ? NeoColors.borderDark : NeoColors.borderLight;
    final muted = dark ? NeoColors.mutedDark : NeoColors.mutedLight;
    final soft = dark ? NeoColors.accentSoftDark : NeoColors.accentSoftLight;
    final cuerpo = dark ? const Color(0xFFC3CEE2) : const Color(0xFF33445F);
    const accent = NeoColors.accent;
    const onAccent = NeoColors.onAccent;

    final radio8 = BorderRadius.circular(8);
    final radio10 = BorderRadius.circular(10);
    final radio12 = BorderRadius.circular(12);

    return ThemeData(
      useMaterial3: true,
      brightness: dark ? Brightness.dark : Brightness.light,
      colorScheme: ColorScheme(
        brightness: dark ? Brightness.dark : Brightness.light,
        primary: accent,
        onPrimary: onAccent,
        secondary: accent,
        onSecondary: onAccent,
        error: const Color(0xFFC62828),
        onError: Colors.white,
        surface: paper,
        onSurface: ink,
        outline: border,
        primaryContainer: soft,
        onPrimaryContainer: ink,
        secondaryContainer: soft,
        onSecondaryContainer: ink,
      ),
      dividerColor: border,
      dividerTheme: DividerThemeData(color: border, thickness: 1, space: 1),
      hoverColor: accent.withValues(alpha: 0.06),
      scaffoldBackgroundColor: bg,
      appBarTheme: AppBarTheme(
        backgroundColor: paper,
        foregroundColor: ink,
        elevation: 0,
        scrolledUnderElevation: 0,
        surfaceTintColor: Colors.transparent,
        shape: Border(bottom: BorderSide(color: border)),
        titleTextStyle: TextStyle(fontSize: 20, fontWeight: FontWeight.w600, color: ink),
      ),
      navigationRailTheme: NavigationRailThemeData(
        backgroundColor: paper,
        indicatorColor: soft,
        selectedIconTheme: const IconThemeData(color: accent),
        unselectedIconTheme: IconThemeData(color: muted),
        selectedLabelTextStyle: const TextStyle(color: accent, fontWeight: FontWeight.w600),
        unselectedLabelTextStyle: TextStyle(color: muted),
      ),
      bottomNavigationBarTheme: BottomNavigationBarThemeData(
        backgroundColor: paper,
        selectedItemColor: accent,
        unselectedItemColor: muted,
        selectedLabelStyle: const TextStyle(fontWeight: FontWeight.w600),
      ),
      cardTheme: CardThemeData(
        elevation: 0,
        color: paper,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(borderRadius: radio10, side: BorderSide(color: border)),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: paper,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(borderRadius: radio12),
      ),
      bottomSheetTheme: BottomSheetThemeData(
        backgroundColor: paper,
        surfaceTintColor: Colors.transparent,
        shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(12))),
      ),
      popupMenuTheme: PopupMenuThemeData(
        color: paper,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(borderRadius: radio8, side: BorderSide(color: border)),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: paper,
        hintStyle: TextStyle(color: muted),
        labelStyle: TextStyle(color: muted),
        border: OutlineInputBorder(borderRadius: radio8, borderSide: BorderSide(color: border)),
        enabledBorder: OutlineInputBorder(borderRadius: radio8, borderSide: BorderSide(color: border)),
        focusedBorder: OutlineInputBorder(borderRadius: radio8, borderSide: const BorderSide(color: accent, width: 2)),
        errorBorder: OutlineInputBorder(borderRadius: radio8, borderSide: const BorderSide(color: Color(0xFFC62828))),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: accent,
          foregroundColor: onAccent,
          elevation: 0,
          minimumSize: const Size(64, 44),
          textStyle: const TextStyle(fontWeight: FontWeight.w600),
          shape: RoundedRectangleBorder(borderRadius: radio8),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: accent,
          foregroundColor: onAccent,
          minimumSize: const Size(64, 44),
          textStyle: const TextStyle(fontWeight: FontWeight.w600),
          shape: RoundedRectangleBorder(borderRadius: radio8),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: dark ? ink : accent,
          side: BorderSide(color: dark ? border : accent),
          minimumSize: const Size(64, 44),
          textStyle: const TextStyle(fontWeight: FontWeight.w600),
          shape: RoundedRectangleBorder(borderRadius: radio8),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: dark ? const Color(0xFF7FA8EE) : accent,
          textStyle: const TextStyle(fontWeight: FontWeight.w600),
        ),
      ),
      floatingActionButtonTheme: FloatingActionButtonThemeData(
        backgroundColor: accent,
        foregroundColor: onAccent,
        elevation: 2,
        shape: RoundedRectangleBorder(borderRadius: radio12),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: paper,
        selectedColor: soft,
        checkmarkColor: accent,
        side: BorderSide(color: border),
        shape: RoundedRectangleBorder(borderRadius: radio8),
        labelStyle: TextStyle(fontWeight: FontWeight.w500, color: ink),
      ),
      progressIndicatorTheme: const ProgressIndicatorThemeData(color: accent),
      textTheme: TextTheme(
        headlineLarge: TextStyle(fontSize: 28, fontWeight: FontWeight.w700, color: ink),
        headlineMedium: TextStyle(fontSize: 24, fontWeight: FontWeight.w700, color: ink),
        headlineSmall: TextStyle(fontSize: 20, fontWeight: FontWeight.w600, color: ink),
        titleLarge: TextStyle(fontSize: 18, fontWeight: FontWeight.w600, color: ink),
        titleMedium: TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: ink),
        titleSmall: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: ink),
        bodyLarge: TextStyle(fontSize: 16, color: ink),
        bodyMedium: TextStyle(fontSize: 14, color: cuerpo),
        bodySmall: TextStyle(fontSize: 12, color: muted),
        labelLarge: TextStyle(fontWeight: FontWeight.w600, color: ink),
        labelSmall: TextStyle(color: muted),
      ),
    );
  }
}
