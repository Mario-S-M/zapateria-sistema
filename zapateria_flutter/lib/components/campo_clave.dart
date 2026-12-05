import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

/// Campo de contraseña con el ojo para revisar lo escrito.
class CampoClave extends StatefulWidget {
  final TextEditingController controller;
  final String etiqueta;
  final String? ayuda;
  final String? error;
  final IconData? icono;
  final bool autofocus;
  final Iterable<String>? autofillHints;
  final FormFieldValidator<String>? validator;
  final ValueChanged<String>? onSubmitted;

  const CampoClave({
    super.key,
    required this.controller,
    required this.etiqueta,
    this.ayuda,
    this.error,
    this.icono,
    this.autofocus = false,
    this.autofillHints,
    this.validator,
    this.onSubmitted,
  });

  @override
  State<CampoClave> createState() => _CampoClaveState();
}

class _CampoClaveState extends State<CampoClave> {
  bool _ver = false;

  @override
  Widget build(BuildContext context) {
    return TextFormField(
      controller: widget.controller,
      obscureText: !_ver,
      autofocus: widget.autofocus,
      autofillHints: widget.autofillHints,
      inputFormatters: [LengthLimitingTextInputFormatter(200)],
      validator: widget.validator,
      onFieldSubmitted: widget.onSubmitted,
      decoration: InputDecoration(
        labelText: widget.etiqueta,
        helperText: widget.ayuda,
        errorText: widget.error,
        errorMaxLines: 3,
        prefixIcon: widget.icono == null ? null : Icon(widget.icono),
        suffixIcon: IconButton(
          tooltip: _ver ? 'Ocultar' : 'Mostrar',
          icon: Icon(_ver ? Icons.visibility_off : Icons.visibility),
          onPressed: () => setState(() => _ver = !_ver),
        ),
      ),
    );
  }
}
