import 'package:flutter/material.dart';
import 'package:zapateria_flutter/services/auth_service.dart';
import 'package:zapateria_flutter/services/huella.dart';
import 'package:zapateria_flutter/utils/pedir_clave.dart';

/// Antes de algo delicado: huella en el celular; contraseña donde no hay huella (web).
Future<bool> confirmarAccion(BuildContext context, String motivo) async {
  if (await huella.disponible()) return huella.verificar(motivo);
  if (!context.mounted) return false;
  return pedirClave(context, titulo: motivo, etiqueta: 'Contraseña de la tienda', validar: authService.confirmar);
}
