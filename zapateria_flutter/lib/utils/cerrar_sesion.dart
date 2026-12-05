import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:zapateria_flutter/providers/auth_provider.dart';

/// Pregunta antes de cerrar: un toque por error dejaría la tienda en el login.
Future<void> pedirCerrarSesion(BuildContext context) async {
  final auth = context.read<AuthProvider>();
  final si = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: const Text('Cerrar sesión'),
      content: Text(auth.dispositivo == null
          ? '¿Quieres salir en este equipo?'
          : '¿Quieres salir? Sesión de "${auth.dispositivo!.nombre}".'),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
        ElevatedButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Cerrar sesión')),
      ],
    ),
  );
  if (si == true) await auth.cerrarSesion();
}
