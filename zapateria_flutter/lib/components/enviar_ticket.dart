import 'package:flutter/material.dart';
import 'package:zapateria_flutter/services/auth_service.dart';
import 'package:zapateria_flutter/utils/error_utils.dart';

/// Pide el correo del cliente y le manda el ticket de [folio].
Future<void> enviarTicketPorCorreo(BuildContext context, String folio) async {
  final mensajes = ScaffoldMessenger.of(context);
  final correo = await showDialog<String>(context: context, builder: (_) => const _DialogoCorreo());
  if (correo == null) return;
  mensajes.showSnackBar(const SnackBar(content: Text('Enviando ticket…')));
  try {
    await authService.enviarTicket(folio, correo);
    mensajes.showSnackBar(SnackBar(content: Text('Ticket enviado a $correo')));
  } catch (e) {
    mensajes.showSnackBar(SnackBar(content: Text(friendlyError(e))));
  }
}

class _DialogoCorreo extends StatefulWidget {
  const _DialogoCorreo();

  @override
  State<_DialogoCorreo> createState() => _DialogoCorreoState();
}

class _DialogoCorreoState extends State<_DialogoCorreo> {
  final _formulario = GlobalKey<FormState>();
  final _correo = TextEditingController();

  @override
  void dispose() {
    _correo.dispose();
    super.dispose();
  }

  void _aceptar() {
    if (_formulario.currentState!.validate()) Navigator.pop(context, _correo.text.trim());
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Enviar ticket por correo'),
      content: Form(
        key: _formulario,
        child: TextFormField(
          controller: _correo,
          autofocus: true,
          keyboardType: TextInputType.emailAddress,
          decoration: const InputDecoration(labelText: 'Correo del cliente'),
          validator: (v) => RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(v?.trim() ?? '') ? null : 'Correo no válido',
          onFieldSubmitted: (_) => _aceptar(),
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancelar')),
        ElevatedButton(onPressed: _aceptar, child: const Text('Enviar')),
      ],
    );
  }
}
