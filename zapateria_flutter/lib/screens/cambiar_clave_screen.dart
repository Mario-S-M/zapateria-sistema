import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:zapateria_flutter/components/campo_clave.dart';
import 'package:zapateria_flutter/providers/auth_provider.dart';
import 'package:zapateria_flutter/utils/error_utils.dart';
import 'package:zapateria_flutter/utils/validaciones.dart';

/// Cambio de la contraseña personal. [obligatorio] cuando aún tiene la que le asignaron.
class CambiarClaveScreen extends StatefulWidget {
  final bool obligatorio;
  const CambiarClaveScreen({super.key, this.obligatorio = false});

  @override
  State<CambiarClaveScreen> createState() => _CambiarClaveScreenState();
}

class _CambiarClaveScreenState extends State<CambiarClaveScreen> {
  final _formulario = GlobalKey<FormState>();
  final _actual = TextEditingController();
  final _nueva = TextEditingController();
  final _repetida = TextEditingController();
  bool _guardando = false;
  String? _error;

  @override
  void dispose() {
    _actual.dispose();
    _nueva.dispose();
    _repetida.dispose();
    super.dispose();
  }

  Future<void> _guardar() async {
    if (!_formulario.currentState!.validate()) return;
    setState(() {
      _guardando = true;
      _error = null;
    });
    final auth = context.read<AuthProvider>();
    final mensajes = ScaffoldMessenger.of(context);
    try {
      await auth.cambiarClave(_actual.text, _nueva.text);
      mensajes.showSnackBar(const SnackBar(content: Text('Contraseña cambiada')));
      if (mounted && !widget.obligatorio) Navigator.pop(context);
    } catch (e) {
      if (mounted) {
        setState(() {
          _guardando = false;
          _error = friendlyError(e);
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.read<AuthProvider>();
    return Scaffold(
      appBar: AppBar(title: const Text('Cambiar mi contraseña'), automaticallyImplyLeading: !widget.obligatorio),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 400),
            child: Form(
              key: _formulario,
              autovalidateMode: AutovalidateMode.onUserInteraction,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (widget.obligatorio) ...[
                    const Text('Te asignaron una contraseña temporal. Pon la tuya para continuar.'),
                    const SizedBox(height: 16),
                  ],
                  CampoClave(controller: _actual, etiqueta: 'Contraseña actual', validator: validarContrasena),
                  const SizedBox(height: 12),
                  CampoClave(
                    controller: _nueva,
                    etiqueta: 'Contraseña nueva',
                    ayuda: 'Mínimo 8, con letras y números',
                    validator: validarClaveNueva,
                  ),
                  const SizedBox(height: 12),
                  CampoClave(
                    controller: _repetida,
                    etiqueta: 'Repite la nueva',
                    validator: (v) => v == _nueva.text ? null : 'No coinciden',
                    onSubmitted: (_) => _guardar(),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 12),
                    Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
                  ],
                  const SizedBox(height: 16),
                  ElevatedButton(onPressed: _guardando ? null : _guardar, child: const Text('Guardar')),
                  if (widget.obligatorio) TextButton(onPressed: auth.cerrarSesion, child: const Text('Salir')),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
