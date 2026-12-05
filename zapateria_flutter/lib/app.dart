import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:zapateria_flutter/navigation/main_shell.dart';
import 'package:zapateria_flutter/providers/auth_provider.dart';
import 'package:zapateria_flutter/providers/theme_provider.dart';
import 'package:zapateria_flutter/screens/cambiar_clave_screen.dart';
import 'package:zapateria_flutter/screens/login_screen.dart';

final _navegador = GlobalKey<NavigatorState>();

class ZapateriaApp extends StatelessWidget {
  const ZapateriaApp({super.key});

  @override
  Widget build(BuildContext context) {
    final themeProvider = context.watch<ThemeProvider>();

    return MaterialApp(
      title: 'Zapatería',
      debugShowCheckedModeBanner: false,
      theme: themeProvider.theme,
      navigatorKey: _navegador,
      initialRoute: '/',
      routes: {
        '/': (context) => const _PuertaSesion(),
        '/zapato-form': (context) => const _PlaceholderScreen(label: 'Zapato Form'),
      },
    );
  }
}

/// Nada de la tienda se construye sin sesión activa.
class _PuertaSesion extends StatelessWidget {
  const _PuertaSesion();

  @override
  Widget build(BuildContext context) {
    final estado = context.watch<AuthProvider>().estado;
    if (estado != EstadoSesion.activa) {
      // Si la sesión se pierde con pantallas abiertas encima, se cierran.
      WidgetsBinding.instance.addPostFrameCallback((_) => _navegador.currentState?.popUntil((r) => r.isFirst));
    }
    return switch (estado) {
      EstadoSesion.cargando => const Scaffold(body: Center(child: CircularProgressIndicator())),
      EstadoSesion.sinSesion => const LoginScreen(),
      EstadoSesion.bloqueada => const BloqueoScreen(),
      EstadoSesion.cambiarClave => const CambiarClaveScreen(obligatorio: true),
      EstadoSesion.activa => const MainShell(),
    };
  }
}

class _PlaceholderScreen extends StatelessWidget {
  final String label;
  const _PlaceholderScreen({required this.label});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(label)),
      body: const Center(child: Text('Ruta en construcción')),
    );
  }
}
