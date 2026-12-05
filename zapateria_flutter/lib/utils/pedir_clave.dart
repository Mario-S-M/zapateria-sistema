import 'package:flutter/material.dart';
import 'package:zapateria_flutter/utils/error_utils.dart';

/// Diálogo que pide una clave y la valida con [validar]; muestra el error sin cerrarse.
Future<bool> pedirClave(
  BuildContext context, {
  required String titulo,
  required String etiqueta,
  required Future<void> Function(String) validar,
}) async {
  final ok = await showDialog<bool>(
    context: context,
    builder: (_) => _DialogoClave(titulo, etiqueta, validar),
  );
  return ok ?? false;
}

class _DialogoClave extends StatefulWidget {
  final String titulo;
  final String etiqueta;
  final Future<void> Function(String) validar;
  const _DialogoClave(this.titulo, this.etiqueta, this.validar);

  @override
  State<_DialogoClave> createState() => _DialogoClaveState();
}

class _DialogoClaveState extends State<_DialogoClave> {
  final _clave = TextEditingController();
  bool _enviando = false;
  String? _error;

  @override
  void dispose() {
    _clave.dispose();
    super.dispose();
  }

  Future<void> _aceptar() async {
    if (_enviando || _clave.text.isEmpty) return;
    setState(() {
      _enviando = true;
      _error = null;
    });
    try {
      await widget.validar(_clave.text);
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(() {
          _enviando = false;
          _error = friendlyError(e);
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: Text(widget.titulo),
      content: TextField(
        controller: _clave,
        autofocus: true,
        obscureText: true,
        decoration: InputDecoration(labelText: widget.etiqueta, errorText: _error, errorMaxLines: 3),
        onSubmitted: (_) => _aceptar(),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancelar')),
        ElevatedButton(onPressed: _enviando ? null : _aceptar, child: const Text('Aceptar')),
      ],
    );
  }
}
