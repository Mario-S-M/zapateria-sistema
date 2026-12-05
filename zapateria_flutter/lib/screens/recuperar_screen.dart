import 'package:zapateria_flutter/components/campo_clave.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:zapateria_flutter/services/auth_service.dart';
import 'package:zapateria_flutter/utils/error_utils.dart';
import 'package:zapateria_flutter/utils/validaciones.dart';

/// Cambia una clave olvidada con un código enviado al correo del dueño.
class RecuperarScreen extends StatefulWidget {
  const RecuperarScreen({super.key});

  @override
  State<RecuperarScreen> createState() => _RecuperarScreenState();
}

class _RecuperarScreenState extends State<RecuperarScreen> {
  final _formulario = GlobalKey<FormState>();
  final _codigo = TextEditingController();
  final _nueva = TextEditingController();
  final _repetida = TextEditingController();
  String _cual = 'cuenta';
  final _nombre = TextEditingController();
  Desafio? _desafio;
  bool _ocupado = false;
  String? _error;

  @override
  void dispose() {
    _nombre.dispose();
    _codigo.dispose();
    _nueva.dispose();
    _repetida.dispose();
    super.dispose();
  }

  Future<void> _hacer(Future<void> Function() accion) async {
    setState(() {
      _ocupado = true;
      _error = null;
    });
    try {
      await accion();
    } catch (e) {
      _error = friendlyError(e);
    }
    if (mounted) setState(() => _ocupado = false);
  }

  Future<void> _pedir() async {
    if (!_formulario.currentState!.validate()) return;
    await _hacer(() async =>
        _desafio = await authService.recuperar(_cual, _cual == 'cuenta' ? ordenarNombre(_nombre.text) : null));
  }

  Future<void> _cambiar() async {
    if (!_formulario.currentState!.validate()) return;
    await _hacer(() async {
      await authService.restablecer(_desafio!.id, _codigo.text.trim(), _nueva.text);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Clave cambiada. Ya puedes entrar.')));
      Navigator.pop(context);
    });
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Recuperar clave')),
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
                  if (_desafio == null) ...[
                    const Text('Elige qué clave olvidaste. Te enviaremos un código por correo.'),
                    const SizedBox(height: 16),
                    SegmentedButton<String>(
                      segments: const [
                        ButtonSegment(value: 'cuenta', label: Text('La mía')),
                        ButtonSegment(value: 'contrasena', label: Text('De la tienda')),
                        ButtonSegment(value: 'dueno', label: Text('Del dueño')),
                      ],
                      selected: {_cual},
                      onSelectionChanged: (s) => setState(() => _cual = s.first),
                    ),
                    if (_cual == 'cuenta') ...[
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _nombre,
                        textCapitalization: TextCapitalization.words,
                        decoration: const InputDecoration(labelText: 'Tu nombre'),
                        validator: validarNombre,
                      ),
                    ],
                  ] else ...[
                    Text('Código enviado a ${_desafio!.correo}. Vence en 10 minutos.'),
                    const SizedBox(height: 16),
                    TextFormField(
                      controller: _codigo,
                      keyboardType: TextInputType.number,
                      maxLength: 6,
                      inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                      decoration: const InputDecoration(labelText: 'Código', counterText: ''),
                      validator: validarCodigo,
                    ),
                    const SizedBox(height: 12),
                    CampoClave(
                      controller: _nueva,
                      etiqueta: 'Clave nueva',
                      ayuda: 'Mínimo 8, con letras y números',
                      validator: validarClaveNueva,
                    ),
                    const SizedBox(height: 12),
                    CampoClave(
                      controller: _repetida,
                      etiqueta: 'Repite la clave nueva',
                      validator: (v) => v == _nueva.text ? null : 'No coinciden',
                    ),
                    TextButton(
                      onPressed: _ocupado ? null : () => setState(() => _desafio = null),
                      child: const Text('Pedir otro código'),
                    ),
                  ],
                  if (_error != null) ...[
                    const SizedBox(height: 12),
                    Text(_error!, style: TextStyle(color: theme.colorScheme.error)),
                  ],
                  const SizedBox(height: 16),
                  ElevatedButton(
                    onPressed: _ocupado ? null : (_desafio == null ? _pedir : _cambiar),
                    child: Text(_desafio == null ? 'Enviar código' : 'Cambiar clave'),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
