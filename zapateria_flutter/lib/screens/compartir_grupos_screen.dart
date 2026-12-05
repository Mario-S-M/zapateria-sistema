import 'dart:async';

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:zapateria_flutter/components/neo_style.dart';
import 'package:zapateria_flutter/services/grupos_service.dart';
import 'package:zapateria_flutter/services/publicacion_service.dart';
import 'package:zapateria_flutter/utils/error_utils.dart';
import 'package:zapateria_flutter/utils/price_utils.dart';

/// Texto que se pega en el grupo: el anuncio y el enlace a la publicación de la Página
/// (Facebook arma con él la vista previa con foto).
String textoParaGrupo(PublicacionDetalle p) {
  final desde = p.precios.length > 1 ? 'Desde ' : '';
  final enlace = p.redes['facebook'] ?? '';
  return [p.titulo, '$desde${formatPesoCorto(p.precio)}', '', p.descripcion, if (enlace.isNotEmpty) '\n$enlace']
      .join('\n');
}

/// Pausa entre un grupo y el siguiente, para no publicar en todos de golpe.
const kPausaEntreGrupos = Duration(hours: 1);

/// Desde cuándo toca el siguiente grupo; null si ya se puede.
DateTime? esperaHasta(Iterable<DateTime?> compartidos, DateTime ahora) {
  final fechas = compartidos.whereType<DateTime>().toList()..sort();
  if (fechas.isEmpty) return null;
  final hasta = fechas.last.add(kPausaEntreGrupos);
  return hasta.isAfter(ahora) ? hasta : null;
}

/// Paso que sigue a publicar en Facebook. Meta no deja publicar en grupos desde una app:
/// cada botón copia el anuncio y abre el grupo, y la persona pega y publica.
class CompartirGruposScreen extends StatefulWidget {
  final PublicacionDetalle publicacion;
  const CompartirGruposScreen({super.key, required this.publicacion});

  @override
  State<CompartirGruposScreen> createState() => _CompartirGruposScreenState();
}

class _CompartirGruposScreenState extends State<CompartirGruposScreen> {
  List<GrupoFacebook>? _grupos;
  late final Set<String> _listos = {...widget.publicacion.compartidoEn};
  final _abiertos = <String>{};
  String? _error;

  /// Marcados en esta visita: cuentan para la pausa sin esperar a recargar.
  final _recientes = <String, DateTime>{};
  late final Timer _reloj;

  @override
  void initState() {
    super.initState();
    _cargar();
    _reloj = Timer.periodic(const Duration(seconds: 30), (_) => setState(() {}));
  }

  @override
  void dispose() {
    _reloj.cancel();
    super.dispose();
  }

  Future<void> _cargar() async {
    try {
      final grupos = await gruposService.listar();
      if (mounted) {
        setState(() {
          _grupos = grupos;
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = friendlyError(e));
    }
  }

  void _aviso(String texto) {
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(texto)));
  }

  Future<void> _abrir(GrupoFacebook g) async {
    await Clipboard.setData(ClipboardData(text: textoParaGrupo(widget.publicacion)));
    if (!await launchUrl(Uri.parse(g.url), mode: LaunchMode.externalApplication)) {
      _aviso('No se pudo abrir el grupo');
      return;
    }
    if (mounted) setState(() => _abiertos.add(g.id));
    _aviso('Anuncio copiado: pégalo en «${g.nombre}» y publica');
  }

  Future<void> _marcar(GrupoFacebook g, bool listo) async {
    setState(() {
      listo ? _listos.add(g.id) : _listos.remove(g.id);
      listo ? _recientes[g.id] = DateTime.now() : _recientes.remove(g.id);
    });
    try {
      await gruposService.marcar(widget.publicacion.id, g.id, listo);
    } catch (e) {
      if (mounted) setState(() => listo ? _listos.remove(g.id) : _listos.add(g.id));
      _aviso(friendlyError(e));
    }
  }

  Future<void> _agregar() async {
    final nombre = TextEditingController();
    final url = TextEditingController();
    final si = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Agregar grupo'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: nombre, decoration: const InputDecoration(labelText: 'Nombre')),
            const SizedBox(height: 12),
            TextField(controller: url, decoration: const InputDecoration(labelText: 'Enlace del grupo')),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          ElevatedButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Agregar')),
        ],
      ),
    );
    if (si != true) return;
    try {
      await gruposService.crear(nombre.text, url.text.trim().split('?').first);
      await _cargar();
    } catch (e) {
      _aviso(friendlyError(e));
    }
  }

  Future<void> _quitar(GrupoFacebook g) async {
    final si = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Quitar de la lista'),
        content: Text('«${g.nombre}» ya no aparecerá aquí. La Página sigue en el grupo.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          ElevatedButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Quitar')),
        ],
      ),
    );
    if (si != true) return;
    try {
      await gruposService.eliminar(g.id);
      await _cargar();
    } catch (e) {
      _aviso(friendlyError(e));
    }
  }

  static String _hace(DateTime fecha) {
    final d = DateTime.now().difference(fecha);
    if (d.inMinutes < 60) return 'hace ${d.inMinutes} min';
    if (d.inHours < 24) return 'hace ${d.inHours} h';
    return 'hace ${d.inDays} días';
  }

  @override
  Widget build(BuildContext context) {
    final grupos = _grupos;
    final pendientes = grupos?.where((g) => !_listos.contains(g.id)).toList() ?? [];
    // Toca el que lleva más tiempo sin recibir un anuncio.
    final cola = pendientes.where((g) => !_abiertos.contains(g.id)).toList()
      ..sort((a, b) => (a.ultimaVez ?? DateTime(2000)).compareTo(b.ultimaVez ?? DateTime(2000)));
    final siguiente = cola.firstOrNull;
    final hasta = esperaHasta([...?grupos?.map((g) => g.ultimaVez), ..._recientes.values], DateTime.now());
    return Scaffold(
      appBar: AppBar(
        title: const Text('Compartir en grupos'),
        actions: [IconButton(tooltip: 'Agregar grupo', icon: const Icon(Icons.group_add), onPressed: _agregar)],
      ),
      body: Align(
        alignment: Alignment.topCenter,
        child: ConstrainedBox(
          constraints: BoxConstraints(maxWidth: kIsWeb ? 800 : double.infinity),
          child: _error != null
              ? Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [Text(_error!), ElevatedButton(onPressed: _cargar, child: const Text('Reintentar'))],
                  ),
                )
              : grupos == null
                  ? const Center(child: CircularProgressIndicator())
                  : ListView(
                      padding: const EdgeInsets.all(16),
                      children: [
                        Text(
                          '${grupos.length - pendientes.length} de ${grupos.length} grupos. '
                          'En Facebook usa el perfil de la zapatería, pega y publica; al volver, marca el grupo.',
                        ),
                        const SizedBox(height: 12),
                        if (siguiente != null)
                          ElevatedButton.icon(
                            onPressed: hasta == null ? () => _abrir(siguiente) : null,
                            icon: Icon(hasta == null ? Icons.open_in_new : Icons.schedule),
                            label: Text(
                              hasta == null
                                  ? 'Copiar y abrir: ${siguiente.nombre}'
                                  : 'El siguiente toca a las ${TimeOfDay.fromDateTime(hasta).format(context)}',
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        if (siguiente != null && hasta != null)
                          const Padding(
                            padding: EdgeInsets.only(top: 6),
                            child: Text('Se deja una hora entre grupos para que no parezca spam.'),
                          ),
                        const SizedBox(height: 12),
                        for (final g in grupos)
                          NeoCard(
                            padding: EdgeInsets.zero,
                            margin: const EdgeInsets.only(bottom: 8),
                            child: ListTile(
                              leading: Checkbox(value: _listos.contains(g.id), onChanged: (v) => _marcar(g, v!)),
                              title: Text(g.nombre),
                              subtitle: Text([
                                if (g.nota != null) g.nota!,
                                if (g.ultimaVez != null) 'Último anuncio ${_hace(g.ultimaVez!)}',
                              ].join('\n')),
                              trailing: IconButton(
                                tooltip: 'Copiar y abrir',
                                icon: const Icon(Icons.open_in_new),
                                onPressed: () => _abrir(g),
                              ),
                              onLongPress: () => _quitar(g),
                            ),
                          ),
                        if (grupos.isEmpty) const Text('Todavía no hay grupos: agrégalos con el botón de arriba.'),
                        const SizedBox(height: 8),
                        OutlinedButton(onPressed: () => Navigator.pop(context), child: const Text('Terminar')),
                      ],
                    ),
        ),
      ),
    );
  }
}
