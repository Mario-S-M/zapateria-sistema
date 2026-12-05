import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:zapateria_flutter/components/publicacion_badge.dart';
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

  /// Marca el anuncio como revisado (requisito para publicar).
  final VoidCallback alRevisar;

  /// Todo lo elegido quedó publicado: recibe las redes.
  final ValueChanged<List<String>>? alPublicar;

  /// Abre el paso de compartir en grupos.
  final VoidCallback? alCompartir;

  const PublicarRedes(
      {super.key,
      required this.publicacion,
      required this.guardar,
      required this.alCambiar,
      required this.alRevisar,
      this.alPublicar,
      this.alCompartir});

  @override
  State<PublicarRedes> createState() => _PublicarRedesState();
}

class _PublicarRedesState extends State<PublicarRedes> {
  final _elegidas = <String>{};
  bool _publicando = false;
  String? _resultado;

  Future<void> _publicar() async {
    // Lo ya publicado no se puede volver a elegir: primero hay que bajarlo.
    final destinos = _elegidas.where((d) => !widget.publicacion.redes.containsKey(d)).toList();
    if (destinos.isEmpty) return;
    final donde = destinos.map((d) => _nombres[d]).join(' e ');
    final si = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Publicar en $donde'),
        content: const Text('Saldrá en la cuenta real de la zapatería, a la vista de sus seguidores.'),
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
      final resultados = await publicacionService.publicarEnRedes(id, destinos, false);
      _resultado = resultados
          .map((r) => r.ok ? '${_nombres[r.destino]}: publicado' : '${_nombres[r.destino]}: ${r.error}')
          .join('\n');
      widget.alCambiar(await publicacionService.getOne(id));
      if (mounted) setState(() => _elegidas.removeWhere((d) => resultados.any((r) => r.destino == d && r.ok)));
      if (mounted && resultados.every((r) => r.ok)) widget.alPublicar?.call(destinos);
    } catch (e) {
      _resultado = '${friendlyError(e)}\nRevisa la Página antes de reintentar.';
    }
    if (mounted) setState(() => _publicando = false);
  }

  Future<bool> _confirmar(String titulo, String detalle, String boton) async {
    final si = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(titulo),
        content: Text(detalle),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          ElevatedButton(onPressed: () => Navigator.pop(ctx, true), child: Text(boton)),
        ],
      ),
    );
    return si == true && mounted && await confirmarAccion(context, titulo) && mounted;
  }

  Future<void> _hacer(Future<String> Function() accion) async {
    setState(() {
      _publicando = true;
      _resultado = null;
    });
    try {
      _resultado = await accion();
    } catch (e) {
      _resultado = friendlyError(e);
    }
    try {
      widget.alCambiar(await publicacionService.getOne(widget.publicacion.id));
    } catch (_) {
      // El resultado ya se muestra; la pantalla se actualiza al volver a entrar.
    }
    if (mounted) setState(() => _publicando = false);
  }

  /// Baja de una o varias redes: pensado para una urgencia, así que intenta todas.
  Future<void> _bajar(List<String> destinos) async {
    final donde = destinos.map((d) => _nombres[d]).join(' e ');
    if (!await _confirmar('Bajar de $donde', 'La publicación se borra de la red. No se puede deshacer.', 'Bajar'))
      return;
    await _hacer(() async {
      final lineas = <String>[];
      for (final d in destinos) {
        try {
          await publicacionService.bajarDeRed(widget.publicacion.id, d);
          lineas.add('${_nombres[d]}: bajada');
        } catch (e) {
          lineas.add('${_nombres[d]}: NO se bajó. ${friendlyError(e)}');
        }
      }
      return lineas.join('\n');
    });
  }

  Future<void> _actualizarFacebook() async {
    if (!await _confirmar('Actualizar en Facebook', 'El texto actual reemplaza al de la publicación.', 'Actualizar')) {
      return;
    }
    await _hacer(() async {
      await widget.guardar();
      await publicacionService.actualizarEnFacebook(widget.publicacion.id);
      return 'Facebook: texto actualizado';
    });
  }

  /// Una fila por red: publicada (marcada y bloqueada, con sus controles) o por elegir.
  Widget _red(PublicacionDetalle p, String d) {
    final nombre = d == 'facebook' ? 'Página de Facebook' : 'Instagram';
    final enlace = p.redes[d];
    if (enlace == null) {
      return CheckboxListTile(
        contentPadding: EdgeInsets.zero,
        controlAffinity: ListTileControlAffinity.leading,
        value: _elegidas.contains(d),
        onChanged: p.estado == EstadoPublicacion.borrador || _publicando
            ? null
            : (v) => setState(() => v! ? _elegidas.add(d) : _elegidas.remove(d)),
        title: Text(nombre),
        secondary: LogoRed(d),
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: 4),
        Row(
          children: [
            const Icon(Icons.check_box, color: Colors.green),
            const SizedBox(width: 12),
            LogoRed(d),
            const SizedBox(width: 8),
            Expanded(child: Text('$nombre · publicado', style: const TextStyle(fontWeight: FontWeight.w600))),
          ],
        ),
        Wrap(
          alignment: WrapAlignment.end,
          spacing: 4,
          children: [
            if (enlace.isNotEmpty)
              TextButton(
                onPressed: () => launchUrl(Uri.parse(enlace), mode: LaunchMode.externalApplication),
                child: const Text('Ver'),
              ),
            if (d == 'facebook')
              TextButton(onPressed: _publicando ? null : _actualizarFacebook, child: const Text('Actualizar')),
            TextButton(
              style: TextButton.styleFrom(foregroundColor: Theme.of(context).colorScheme.error),
              onPressed: _publicando ? null : () => _bajar([d]),
              child: const Text('Bajar'),
            ),
          ],
        ),
        if (d == 'facebook' && widget.alCompartir != null)
          OutlinedButton.icon(
            onPressed: _publicando ? null : widget.alCompartir,
            icon: const Icon(Icons.groups),
            label: Text('Compartir en grupos (${p.compartidoEn.length})'),
          ),
        if (d == 'instagram') const Text('Instagram no permite editar el texto: bájala y publícala de nuevo.'),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.publicacion;
    if (p.redesDisponibles.isEmpty)
      return const Text('La publicación automática no está configurada en este servidor.');
    final borrador = p.estado == EstadoPublicacion.borrador;
    final redes = ['facebook', 'instagram'].where((d) => p.redesDisponibles.contains(d) || p.redes.containsKey(d));
    final faltan = redes.where((d) => !p.redes.containsKey(d)).toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final d in redes) _red(p, d),
        if (borrador && faltan.isNotEmpty) ...[
          const Text('Revisa el texto, el precio y las fotos antes de publicar.'),
          const SizedBox(height: 8),
          OutlinedButton.icon(
            onPressed: _publicando ? null : widget.alRevisar,
            icon: const Icon(Icons.check),
            label: const Text('Ya lo revisé'),
          ),
        ],
        if (_publicando) ...[
          const LinearProgressIndicator(),
          const Padding(
              padding: EdgeInsets.symmetric(vertical: 6), child: Text('Un momento… no cierres esta pantalla')),
        ],
        if (_resultado != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_resultado!)),
        if (faltan.isNotEmpty && !borrador) ...[
          const SizedBox(height: 8),
          ElevatedButton.icon(
            onPressed: _publicando || !faltan.any(_elegidas.contains) ? null : _publicar,
            icon: const Icon(Icons.send),
            label: Text(faltan.any(_elegidas.contains) ? 'Publicar ahora' : 'Elige dónde publicar'),
          ),
        ],
        if (p.redes.length > 1) ...[
          const SizedBox(height: 8),
          OutlinedButton.icon(
            style: OutlinedButton.styleFrom(foregroundColor: Theme.of(context).colorScheme.error),
            onPressed: _publicando ? null : () => _bajar(p.redes.keys.toList()),
            icon: const Icon(Icons.delete_forever),
            label: const Text('Bajar de todas (urgencia)'),
          ),
        ],
      ],
    );
  }
}
