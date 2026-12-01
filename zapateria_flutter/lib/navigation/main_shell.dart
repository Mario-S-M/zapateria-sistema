import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:zapateria_flutter/components/neo_style.dart';
import 'package:zapateria_flutter/screens/zapatos_screen.dart';
import 'package:zapateria_flutter/screens/ventas_screen.dart';
import 'package:zapateria_flutter/screens/cart_screen.dart';
import 'package:zapateria_flutter/screens/scanner_screen.dart';
import 'package:zapateria_flutter/screens/cierre_caja_screen.dart';
import 'package:zapateria_flutter/screens/inversionistas_screen.dart';
import 'package:zapateria_flutter/screens/categorias_screen.dart';
import 'package:zapateria_flutter/screens/apartados_screen.dart';
import 'package:zapateria_flutter/screens/asesor_screen.dart';
import 'package:zapateria_flutter/services/update_service.dart';

class MainShell extends StatefulWidget {
  const MainShell({super.key});

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  int _currentIndex = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      UpdateService.revisarYAvisar(context);
    });
  }

  static const _asesorIndex = 8;

  // Las pantallas fijas; Asesor se agrega en [_pagesActuales] porque necesita saber si está visible.
  final _pages = [
    const ZapatosScreen(),
    const VentasScreen(),
    const CartScreen(),
    const ScannerScreen(),
    const CierreCajaScreen(),
    const InversionistasScreen(),
    const CategoriasScreen(),
    const ApartadosScreen(),
  ];

  static const _icons = [
    Icons.inventory_2,
    Icons.point_of_sale,
    Icons.shopping_cart,
    Icons.qr_code_scanner,
    Icons.receipt_long,
    Icons.people,
    Icons.category,
    Icons.bookmark_added,
    Icons.support_agent,
  ];

  static const _labels = [
    'Zapatos',
    'Ventas',
    'Carrito',
    'Escanear',
    'Cierre',
    'Inversionistas',
    'Categorías',
    'Apartados',
    'Asesor',
  ];

  List<Widget> get _pagesActuales => [
        ..._pages,
        AsesorScreen(activo: _currentIndex == _asesorIndex),
      ];

  @override
  Widget build(BuildContext context) {
    final t = NeoTheme.of(context);
    final indicatorShape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(8));

    if (kIsWeb) {
      return Scaffold(
        body: Row(
          children: [
            Container(
              decoration: BoxDecoration(
                color: t.paper,
                border: Border(right: BorderSide(color: t.border, width: 1)),
              ),
              child: NavigationRail(
                selectedIndex: _currentIndex,
                onDestinationSelected: (i) => setState(() => _currentIndex = i),
                extended: true,
                minExtendedWidth: 200,
                backgroundColor: Colors.transparent,
                indicatorColor: t.accentSoft,
                indicatorShape: indicatorShape,
                selectedIconTheme: IconThemeData(color: t.accent),
                unselectedIconTheme: IconThemeData(color: t.muted),
                selectedLabelTextStyle: TextStyle(
                  color: t.accent,
                  fontWeight: FontWeight.w600,
                  fontSize: 14,
                ),
                unselectedLabelTextStyle: TextStyle(color: t.muted, fontSize: 14),
                destinations: List.generate(
                  _icons.length,
                  (i) => NavigationRailDestination(
                    icon: Icon(_icons[i]),
                    label: Text(_labels[i]),
                  ),
                ),
              ),
            ),
            Expanded(
              child: IndexedStack(
                index: _currentIndex,
                children: _pagesActuales,
              ),
            ),
          ],
        ),
      );
    }

    return Scaffold(
      body: IndexedStack(
        index: _currentIndex,
        children: _pagesActuales,
      ),
      bottomNavigationBar: SafeArea(
        top: false,
        child: Container(
          decoration: BoxDecoration(
            color: t.paper,
            border: Border(top: BorderSide(color: t.border, width: 1)),
          ),
          child: NavigationBar(
            selectedIndex: _currentIndex,
            onDestinationSelected: (i) => setState(() => _currentIndex = i),
            backgroundColor: Colors.transparent,
            elevation: 0,
            indicatorColor: t.accentSoft,
            indicatorShape: indicatorShape,
            labelTextStyle: WidgetStateProperty.resolveWith(
              (states) => TextStyle(
                fontSize: 11,
                fontWeight: states.contains(WidgetState.selected) ? FontWeight.w600 : FontWeight.w500,
                color: states.contains(WidgetState.selected) ? t.accent : t.muted,
              ),
            ),
            destinations: List.generate(
              _icons.length,
              (i) => NavigationDestination(
                icon: Icon(_icons[i], color: t.muted),
                selectedIcon: Icon(_icons[i], color: t.accent),
                label: _labels[i],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
