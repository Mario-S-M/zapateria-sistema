import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:zapateria_flutter/components/neo_style.dart';
import 'package:zapateria_flutter/config/business_config.dart';
import 'package:zapateria_flutter/providers/auth_provider.dart';
import 'package:zapateria_flutter/screens/recuperar_screen.dart';
import 'package:zapateria_flutter/services/auth_service.dart';
import 'package:zapateria_flutter/utils/error_utils.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _formulario = GlobalKey<FormState>();
  final _usuario = TextEditingController(text: 'tienda');
  final _contrasena = TextEditingController();
  final _nombre = TextEditingController();
  bool _entrando = false;
  bool _ver = false;
  String? _error;
  Desafio? _desafio;
  final _codigo = TextEditingController();

  @override
  void dispose() {
    _codigo.dispose();
    _usuario.dispose();
    _contrasena.dispose();
    _nombre.dispose();
    super.dispose();
  }

  Future<void> _entrar() async {
    if (!_formulario.currentState!.validate()) return;
    setState(() {
      _entrando = true;
      _error = null;
    });
    try {
      final auth = context.read<AuthProvider>();
      if (_desafio != null) {
        await auth.verificarCodigo(_desafio!.id, _codigo.text.trim());
        return;
      }
      final desafio = await auth.iniciarSesion(_usuario.text.trim(), _contrasena.text, _nombre.text.trim());
      if (desafio != null && mounted) {
        setState(() {
          _desafio = desafio;
          _entrando = false;
          _codigo.clear();
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _entrando = false;
          _error = friendlyError(e);
        });
      }
    }
  }

  String? _requerido(String? v) => (v == null || v.trim().length < 2) ? 'Escribe este dato' : null;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 400),
              child: NeoCard(
                padding: const EdgeInsets.all(24),
                child: Form(
                  key: _formulario,
                  child: AutofillGroup(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Icon(Icons.lock_outline, size: 40, color: theme.colorScheme.primary),
                        const SizedBox(height: 12),
                        Text(kBusinessName,
                            textAlign: TextAlign.center,
                            style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700)),
                        const SizedBox(height: 24),
                        if (_desafio == null) ...[
                          TextFormField(
                            controller: _usuario,
                            decoration: const InputDecoration(labelText: 'Usuario'),
                            autofillHints: const [AutofillHints.username],
                            textInputAction: TextInputAction.next,
                            validator: _requerido,
                          ),
                          const SizedBox(height: 12),
                          TextFormField(
                            controller: _contrasena,
                            obscureText: !_ver,
                            autofillHints: const [AutofillHints.password],
                            textInputAction: TextInputAction.next,
                            decoration: InputDecoration(
                              labelText: 'Contraseña',
                              suffixIcon: IconButton(
                                tooltip: _ver ? 'Ocultar' : 'Mostrar',
                                icon: Icon(_ver ? Icons.visibility_off : Icons.visibility),
                                onPressed: () => setState(() => _ver = !_ver),
                              ),
                            ),
                            validator: _requerido,
                          ),
                          const SizedBox(height: 12),
                          TextFormField(
                            controller: _nombre,
                            decoration: const InputDecoration(
                              labelText: 'Nombre de este dispositivo',
                              hintText: 'Ej. Celular de Araceli, Caja',
                              helperText: 'Aparece en el historial de movimientos',
                            ),
                            onFieldSubmitted: (_) => _entrar(),
                            validator: _requerido,
                          ),
                        ] else ...[
                          Text(
                            'Enviamos un código de 6 dígitos a ${_desafio!.correo}. Vence en 10 minutos.',
                            textAlign: TextAlign.center,
                          ),
                          const SizedBox(height: 12),
                          TextFormField(
                            key: const ValueKey('codigo'),
                            controller: _codigo,
                            autofocus: true,
                            keyboardType: TextInputType.number,
                            textAlign: TextAlign.center,
                            maxLength: 6,
                            autofillHints: const [AutofillHints.oneTimeCode],
                            style: const TextStyle(fontSize: 24, letterSpacing: 8),
                            decoration: const InputDecoration(labelText: 'Código', counterText: ''),
                            onFieldSubmitted: (_) => _entrar(),
                            validator: (v) => RegExp(r'^\d{6}$').hasMatch(v?.trim() ?? '') ? null : 'Son 6 dígitos',
                          ),
                          TextButton(
                            onPressed: _entrando
                                ? null
                                : () => setState(() {
                                      _desafio = null;
                                      _error = null;
                                    }),
                            child: const Text('Volver y pedir otro código'),
                          ),
                        ],
                        if (_error != null) ...[
                          const SizedBox(height: 12),
                          Text(_error!, style: TextStyle(color: theme.colorScheme.error)),
                        ],
                        const SizedBox(height: 20),
                        ElevatedButton(
                          onPressed: _entrando ? null : _entrar,
                          child: _entrando
                              ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                              : Text(_desafio == null ? 'Entrar' : 'Confirmar código'),
                        ),
                        if (_desafio == null)
                          TextButton(
                            onPressed: _entrando
                                ? null
                                : () => Navigator.of(context)
                                    .push(MaterialPageRoute(builder: (_) => const RecuperarScreen())),
                            child: const Text('¿Olvidaste una clave?'),
                          ),
                      ],
                    ),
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

/// Hay sesión guardada pero falta la huella.
class BloqueoScreen extends StatelessWidget {
  const BloqueoScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final auth = context.read<AuthProvider>();
    return Scaffold(
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.fingerprint, size: 96, color: Theme.of(context).colorScheme.primary),
            const SizedBox(height: 16),
            ElevatedButton(onPressed: auth.desbloquear, child: const Text('Entrar con huella')),
            const SizedBox(height: 8),
            TextButton(onPressed: auth.cerrarSesion, child: const Text('Usar contraseña')),
          ],
        ),
      ),
    );
  }
}
