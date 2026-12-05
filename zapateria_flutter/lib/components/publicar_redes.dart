import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:zapateria_flutter/services/publicacion_service.dart';
import 'package:zapateria_flutter/utils/confirmar_accion.dart';
import 'package:zapateria_flutter/utils/error_utils.dart';

const _nombres = {'facebook': 'Facebook', 'instagram': 'Instagram'};

/// Publicar el anuncio revisado en la Página de Facebook y el Instagram de la zapatería.
class PublicarRedes extends StatefulWidget {
  final PublicacionDetalle publicacion;

  /// Guarda lo escrito antes de publicar, para que salga justo lo que se ve.
  final Future<PublicacionDetalle> Function() guardar;
  final ValueChanged<PublicacionDetalle> alCambiar;

  const PublicarRedes({super.key, required this.publicacion, required this.guardar, required this.alCambiar});

  @override
  State<PublicarRedes> createState() => _PublicarRedesState();
}

class _PublicarRedesState extends State<PublicarRedes> {
  final _elegidas = <String>{};
  bool _publicando = false;
  String? _resultado;

  @override
  void initState() {
    super.initState();
    _elegidas.addAll(widget.publicacion.redesDisponibles.where((d) => !widget.publicacion.redes.containsKey(d)));
  }

  Future<void> _publicar() async {
    final destinos = _elegidas.toList();
    final repetir = destinos.any(widget.publicacion.redes.containsKey);
    final donde = destinos.map((d) => _nombres[d]).join(' e ');
    final si = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Publicar en $donde'),
        content: Text(repetir
            ? 'Ya se había publicado: saldrá OTRA publicación en la cuenta de la zapatería.'
            : 'Saldrá en la cuenta real de la zapatería, a la vista de sus seguidores.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          ElevatedButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Publicar')),
        ],
      ),
    );
    if (si != true || !mounted || !await confirmarAccion(context, 'Publicar en $donde') || !mounted) return;
    setState(() {
      _publicando = true;
      _resultado = null;
    });
    final id = widget.publicacion.id;
    try {
      await widget.guardar();
      final resultados = await publicacionService.publicarEnRedes(id, destinos, repetir);
      _resultado = resultados
          .map((r) => r.ok ? '${_nombres[r.destino]}: publicado' : '${_nombres[r.destino]}: ${r.error}')
          .join('\n');
      widget.alCambiar(await publicacionService.getOne(id));
      if (mounted) setState(() => _elegidas.removeWhere((d) => resultados.any((r) => r.destino == d && r.ok)));
    } catch (e) {
      _resultado = '${friendlyError(e)}\nRevisa la Página antes de reintentar.';
    }
    if (mounted) setState(() => _publicando = false);
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.publicacion;
    if (p.redesDisponibles.isEmpty)
      return const Text('La publicación automática no está configurada en este servidor.');
    final borrador = p.estado == EstadoPublicacion.borrador;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final d in ['facebook', 'instagram'])
          if (p.redesDisponibles.contains(d))
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              controlAffinity: ListTileControlAffinity.leading,
              value: _elegidas.contains(d),
              onChanged:
                  borrador || _publicando ? null : (v) => setState(() => v! ? _elegidas.add(d) : _elegidas.remove(d)),
              title: Text(d == 'facebook' ? 'Página de Facebook' : 'Instagram'),
              subtitle: p.redes.containsKey(d) ? const Text('Ya publicado') : null,
              secondary: (p.redes[d] ?? '').isEmpty
                  ? null
                  : TextButton(
                      onPressed: () => launchUrl(Uri.parse(p.redes[d]!), mode: LaunchMode.externalApplication),
                      child: const Text('Ver'),
                    ),
            ),
        if (borrador) const Text('Primero pulsa «Ya lo revisé».'),
        if (_publicando) ...[
          const LinearProgressIndicator(),
          const Padding(
              padding: EdgeInsets.symmetric(vertical: 6), child: Text('Publicando… no cierres esta pantalla')),
        ],
        if (_resultado != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_resultado!)),
        ElevatedButton.icon(
          onPressed: borrador || _publicando || _elegidas.isEmpty ? null : _publicar,
          icon: const Icon(Icons.send),
          label: const Text('Publicar ahora'),
        ),
      ],
    );
  }
}
