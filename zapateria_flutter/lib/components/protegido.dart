import 'package:flutter/material.dart';
import 'package:zapateria_flutter/utils/confirmar_accion.dart';

/// Oculta una pantalla hasta confirmar identidad; se vuelve a cerrar al salir de la pestaña.
class Protegido extends StatefulWidget {
  final bool activo;
  final String titulo;
  final Widget Function() construir;
  const Protegido({super.key, required this.activo, required this.titulo, required this.construir});

  @override
  State<Protegido> createState() => _ProtegidoState();
}

class _ProtegidoState extends State<Protegido> {
  bool _abierto = false;

  @override
  void didUpdateWidget(Protegido old) {
    super.didUpdateWidget(old);
    if (!widget.activo) _abierto = false;
  }

  @override
  Widget build(BuildContext context) {
    if (_abierto) return widget.construir();
    return Scaffold(
      appBar: AppBar(title: Text(widget.titulo)),
      body: Center(
        child: ElevatedButton.icon(
          icon: const Icon(Icons.lock_open),
          label: Text('Ver ${widget.titulo.toLowerCase()}'),
          onPressed: () async {
            if (await confirmarAccion(context, 'Ver ${widget.titulo.toLowerCase()}') && mounted) {
              setState(() => _abierto = true);
            }
          },
        ),
      ),
    );
  }
}
