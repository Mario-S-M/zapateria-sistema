import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:zapateria_flutter/components/campo_clave.dart';
import 'package:zapateria_flutter/components/neo_style.dart';
import 'package:zapateria_flutter/services/auth_service.dart';
import 'package:zapateria_flutter/utils/error_utils.dart';
import 'package:zapateria_flutter/utils/validaciones.dart';

/// Alta y cambios de las cuentas personales (área del dueño).
class CuentasTab extends StatefulWidget {
  const CuentasTab({super.key});

  @override
  State<CuentasTab> createState() => _CuentasTabState();
}

class _CuentasTabState extends State<CuentasTab> {
  ({bool permiteCompartida, List<CuentaModel> cuentas})? _datos;
  String? _error;

  @override
  void initState() {
    super.initState();
    _cargar();
  }

  Future<void> _cargar() async {
    try {
      _datos = await authService.cuentas();
      _error = null;
    } catch (e) {
      _error = friendlyError(e);
    }
    if (mounted) setState(() {});
  }

  Future<void> _hacer(Future<void> Function() accion) async {
    final mensajes = ScaffoldMessenger.of(context);
    try {
      await accion();
      await _cargar();
    } catch (e) {
      mensajes.showSnackBar(SnackBar(content: Text(friendlyError(e))));
    }
  }

  Future<void> _formulario([CuentaModel? cuenta]) async {
    final guardado = await showDialog<bool>(context: context, builder: (_) => _DialogoCuenta(cuenta));
    if (guardado == true) await _cargar();
  }

  @override
  Widget build(BuildContext context) {
    if (_error != null) {
      return Center(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Text(_error!),
          TextButton(onPressed: _cargar, child: const Text('Reintentar')),
        ]),
      );
    }
    final datos = _datos;
    if (datos == null) return const Center(child: CircularProgressIndicator());
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        ElevatedButton.icon(
            onPressed: _formulario, icon: const Icon(Icons.person_add), label: const Text('Nueva cuenta')),
        const SizedBox(height: 12),
        if (datos.cuentas.isEmpty)
          const Padding(padding: EdgeInsets.all(16), child: Center(child: Text('Todavía no hay cuentas personales'))),
        for (final c in datos.cuentas)
          NeoCard(
            padding: EdgeInsets.zero,
            margin: const EdgeInsets.only(bottom: 8),
            child: ListTile(
              leading: Icon(c.activa ? Icons.person : Icons.person_off),
              title: Text(c.nombre),
              subtitle: Text([
                c.correo,
                if (!c.activa) 'Desactivada',
                if (c.activa && c.debeCambiar) 'Debe cambiar su contraseña',
              ].join(' · ')),
              onTap: () => _formulario(c),
              trailing: Switch(
                value: c.activa,
                onChanged: (v) => _hacer(() => authService.actualizarCuenta(c.id, activa: v)),
              ),
            ),
          ),
        const SizedBox(height: 8),
        NeoCard(
          padding: EdgeInsets.zero,
          child: SwitchListTile(
            title: const Text('Permitir la contraseña de la tienda'),
            subtitle: const Text('Apágalo cuando cada persona tenga su cuenta, incluido tú'),
            value: datos.permiteCompartida,
            onChanged: (v) => _hacer(() => authService.permitirCompartida(v)),
          ),
        ),
      ],
    );
  }
}

class _DialogoCuenta extends StatefulWidget {
  final CuentaModel? cuenta;
  const _DialogoCuenta(this.cuenta);

  @override
  State<_DialogoCuenta> createState() => _DialogoCuentaState();
}

class _DialogoCuentaState extends State<_DialogoCuenta> {
  final _formulario = GlobalKey<FormState>();
  late final _nombre = TextEditingController(text: widget.cuenta?.nombre ?? '');
  late final _correo = TextEditingController(text: widget.cuenta?.correo ?? '');
  final _clave = TextEditingController();
  bool _debeCambiar = false;
  bool _guardando = false;
  String? _error;

  bool get _nueva => widget.cuenta == null;

  @override
  void dispose() {
    _nombre.dispose();
    _correo.dispose();
    _clave.dispose();
    super.dispose();
  }

  Future<void> _guardar() async {
    if (!_formulario.currentState!.validate()) return;
    setState(() {
      _guardando = true;
      _error = null;
    });
    try {
      if (_nueva) {
        await authService.crearCuenta(ordenarNombre(_nombre.text), _correo.text.trim(), _clave.text, _debeCambiar);
      } else {
        await authService.actualizarCuenta(
          widget.cuenta!.id,
          correo: _correo.text.trim(),
          contrasena: _clave.text.isEmpty ? null : _clave.text,
          debeCambiar: _debeCambiar,
        );
      }
      if (mounted) Navigator.pop(context, true);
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
    return AlertDialog(
      title: Text(_nueva ? 'Nueva cuenta' : widget.cuenta!.nombre),
      content: SizedBox(
        width: 360,
        child: SingleChildScrollView(
          child: Form(
            key: _formulario,
            autovalidateMode: AutovalidateMode.onUserInteraction,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (_nueva) ...[
                  TextFormField(
                    controller: _nombre,
                    autofocus: true,
                    textCapitalization: TextCapitalization.words,
                    inputFormatters: [
                      FilteringTextInputFormatter.allow(letrasDeNombre),
                      LengthLimitingTextInputFormatter(40)
                    ],
                    decoration: const InputDecoration(labelText: 'Nombre', helperText: 'Con este nombre entrará'),
                    validator: validarNombre,
                  ),
                  const SizedBox(height: 12),
                ],
                TextFormField(
                  controller: _correo,
                  keyboardType: TextInputType.emailAddress,
                  decoration: const InputDecoration(labelText: 'Correo', helperText: 'Ahí le llegan sus códigos'),
                  validator: validarCorreo,
                ),
                const SizedBox(height: 12),
                CampoClave(
                  controller: _clave,
                  etiqueta: _nueva ? 'Contraseña' : 'Contraseña nueva (opcional)',
                  ayuda: 'Mínimo 8, con letras y números',
                  validator: (v) => !_nueva && (v == null || v.isEmpty) ? null : validarClaveNueva(v),
                ),
                const SizedBox(height: 8),
                CheckboxListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Que la cambie al entrar'),
                  value: _debeCambiar,
                  onChanged: (v) => setState(() => _debeCambiar = v ?? false),
                ),
                if (_error != null) Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
              ],
            ),
          ),
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancelar')),
        ElevatedButton(onPressed: _guardando ? null : _guardar, child: const Text('Guardar')),
      ],
    );
  }
}
