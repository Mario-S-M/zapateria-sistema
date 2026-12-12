import 'package:zapateria_flutter/config/business_config.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:zapateria_flutter/providers/navegacion_provider.dart';
import 'package:zapateria_flutter/components/neo_style.dart';
import 'package:zapateria_flutter/navigation/island_nav_bar.dart';
import 'package:zapateria_flutter/screens/zapatos_screen.dart';
import 'package:zapateria_flutter/screens/ventas_screen.dart';
import 'package:zapateria_flutter/screens/cart_screen.dart';
import 'package:zapateria_flutter/screens/scanner_screen.dart';
import 'package:zapateria_flutter/screens/cierre_caja_screen.dart';
import 'package:zapateria_flutter/screens/inversionistas_screen.dart';
import 'package:zapateria_flutter/screens/categorias_screen.dart';
import 'package:zapateria_flutter/screens/apartados_screen.dart';
import 'package:zapateria_flutter/screens/asesor_screen.dart';
import 'package:zapateria_flutter/screens/chats_screen.dart';
import 'package:zapateria_flutter/screens/seguridad_screen.dart';
import 'package:zapateria_flutter/components/protegido.dart';
import 'package:zapateria_flutter/utils/cerrar_sesion.dart';
import 'package:zapateria_flutter/screens/publicaciones_screen.dart';
import 'package:zapateria_flutter/services/update_service.dart';

class MainShell extends StatefulWidget {
  const MainShell({super.key});

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  int _currentIndex = 0;
  late final NavegacionProvider _navegacion;
  int _versionVista = 0;

  @override
  void initState() {
    super.initState();
    _navegacion = context.read<NavegacionProvider>();
    _versionVista = _navegacion.version;
    _navegacion.addListener(_alPedirNavegar);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      UpdateService.revisarYAvisar(context);
    });
  }

  @override
  void dispose() {
    _navegacion.removeListener(_alPedirNavegar);
    super.dispose();
  }

  /// El escáner pidió mostrar un calzado: se cambia a la pestaña de Zapatos (la primera).
  void _alPedirNavegar() {
    if (_navegacion.version == _versionVista) return;
    _versionVista = _navegacion.version;
    if (mounted && _currentIndex != 0) setState(() => _currentIndex = 0);
  }

  static const _cierreIndex = 4;
  static const _marketplaceIndex = 8;
  static const _asesorIndex = 10;

  // Las pantallas fijas; Marketplace y Asesor se agregan en [_pagesActuales] porque necesitan
  // saber si están visibles.
  final _pages = [
    const ZapatosScreen(),
    const VentasScreen(),
    const CartScreen(),
    const ScannerScreen(),
    const SizedBox.shrink(), // Cierre: protegido, ver [_pagesActuales]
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
    Icons.storefront,
    Icons.security,
    Icons.support_agent,
    Icons.forum,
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
    'Marketplace',
    'Seguridad',
    'Asesor',
    'Chats',
  ];

  List<Widget> get _pagesActuales => [
        for (var i = 0; i < _pages.length; i++)
          if (i == _cierreIndex)
            Protegido(
              activo: _currentIndex == _cierreIndex,
              titulo: 'Cierre de caja',
              construir: () => const CierreCajaScreen(),
            )
          else
            _pages[i],
        PublicacionesScreen(activo: _currentIndex == _marketplaceIndex),
        const SeguridadScreen(),
        AsesorScreen(activo: _currentIndex == _asesorIndex),
        const ChatsScreen(),
      ];

  @override
  Widget build(BuildContext context) {
    final t = NeoTheme.of(context);
    final indicatorShape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(8));

    final ancho = MediaQuery.of(context).size.width;
    if (kIsWeb && ancho >= 800) {
      return Scaffold(
        body: Row(
          children: [
            Container(
              decoration: BoxDecoration(
                color: t.paper,
                border: Border(right: BorderSide(color: t.border, width: 1)),
              ),
              child: LayoutBuilder(
                builder: (_, c) => SingleChildScrollView(
                  child: ConstrainedBox(
                    constraints: BoxConstraints(minHeight: c.maxHeight),
                    child: IntrinsicHeight(
                      child: NavigationRail(
                        selectedIndex: _currentIndex,
                        onDestinationSelected: (i) => setState(() => _currentIndex = i),
                        extended: true,
                        minExtendedWidth: 200,
                        leading: Padding(
                          padding: const EdgeInsets.fromLTRB(12, 12, 12, 16),
                          child: Image.asset(
                            kLogoColorAsset,
                            width: 176,
                            fit: BoxFit.contain,
                            semanticLabel: kBusinessName,
                            errorBuilder: (_, __, ___) => const SizedBox.shrink(),
                          ),
                        ),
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
                        trailing: Padding(
                          padding: const EdgeInsets.only(top: 12),
                          child: TextButton.icon(
                            style: TextButton.styleFrom(foregroundColor: Theme.of(context).colorScheme.error),
                            onPressed: () => pedirCerrarSesion(context),
                            icon: const Icon(Icons.logout),
                            label: const Text('Cerrar sesión'),
                          ),
                        ),
                        destinations: List.generate(
                          _icons.length,
                          (i) => NavigationRailDestination(
                            icon: Icon(_icons[i]),
                            label: Text(_labels[i]),
                          ),
                        ),
                      ),
                    ),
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
      bottomNavigationBar: ColoredBox(
        color: t.bg,
        child: SafeArea(
          top: false,
          child: IslandNavBar(
            acciones: [IslandAccion(Icons.logout, 'Cerrar sesión', () => pedirCerrarSesion(context))],
            destinos: [
              for (var i = 0; i < _icons.length; i++) IslandDestino(_icons[i], _labels[i]),
            ],
            indice: _currentIndex,
            onSelect: (i) => setState(() => _currentIndex = i),
          ),
        ),
      ),
    );
  }
}
