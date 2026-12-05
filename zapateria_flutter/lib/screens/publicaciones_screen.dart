import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:zapateria_flutter/components/cuota_ia_card.dart';
import 'package:zapateria_flutter/components/neo_style.dart';
import 'package:zapateria_flutter/components/publicacion_badge.dart';
import 'package:zapateria_flutter/components/zapato_image.dart';
import 'package:zapateria_flutter/screens/programacion_screen.dart';
import 'package:zapateria_flutter/screens/publicacion_screen.dart';
import 'package:zapateria_flutter/services/publicacion_service.dart';
import 'package:zapateria_flutter/utils/error_utils.dart';
import 'package:zapateria_flutter/utils/price_utils.dart';

/// Qué calzado ya está en Facebook Marketplace y cuál falta.
class PublicacionesScreen extends StatefulWidget {
  /// La pantalla vive en un IndexedStack: se recarga cada vez que se vuelve a ella.
  final bool activo;
  const PublicacionesScreen({super.key, required this.activo});

  @override
  State<PublicacionesScreen> createState() => _PublicacionesScreenState();
}

class _PublicacionesScreenState extends State<PublicacionesScreen> with SingleTickerProviderStateMixin {
  late final _pestanas = TabController(length: 3, vsync: this);
  List<ZapatoPublicable> _lista = [];
  bool _loading = false;
  String? _error;
  String _busqueda = '';

  @override
  void initState() {
    super.initState();
    if (widget.activo) _load();
  }

  @override
  void dispose() {
    _pestanas.dispose();
    super.dispose();
  }

  @override
  void didUpdateWidget(PublicacionesScreen old) {
    super.didUpdateWidget(old);
    if (widget.activo && !old.activo) _load();
  }

  Future<void> _load() async {
    publicacionService.refrescarCuota();
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      _lista = await publicacionService.getResumen();
    } catch (e) {
      _error = friendlyError(e);
    }
    if (mounted) setState(() => _loading = false);
  }

  Future<void> _abrir(ZapatoPublicable z) async {
    try {
      final id = z.publicacionId ?? (await publicacionService.crear(z.zapatoId)).id;
      if (!mounted) return;
      final publicado =
          await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => PublicacionScreen(id: id)));
      if (!mounted) return;
      // Recién publicado: se muestra en su pestaña.
      if (publicado == true) _pestanas.animateTo(0);
      _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(friendlyError(e))));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final q = _busqueda.trim().toLowerCase();
    final filtrados =
        _lista.where((z) => q.isEmpty || '${z.nombre} ${z.modelo} ${z.marca ?? ''}'.toLowerCase().contains(q)).toList();
    final publicados = filtrados.where((z) => z.publicado).toList()
      ..sort((a, b) => b.publicadoEl.compareTo(a.publicadoEl));
    final borradores = filtrados.where((z) => z.estado != null && !z.publicado).toList();
    final pendientes = filtrados.where((z) => z.estado == null).toList();

    return Scaffold(
      appBar: AppBar(
        title: const Text('Marketplace'),
        actions: [
          IconButton(
            tooltip: 'Publicación programada',
            icon: const Icon(Icons.schedule_send),
            onPressed: () async {
              await Navigator.of(context).push(MaterialPageRoute(builder: (_) => const ProgramacionScreen()));
              if (mounted) _load();
            },
          ),
          IconButton(tooltip: 'Actualizar', icon: const Icon(Icons.refresh), onPressed: _load),
        ],
        bottom: TabBar(
          controller: _pestanas,
          tabs: [
            Tab(text: 'Publicados (${publicados.length})'),
            Tab(text: 'Borradores (${borradores.length})'),
            Tab(text: 'Faltan (${pendientes.length})'),
          ],
        ),
      ),
      body: Align(
        alignment: Alignment.topCenter,
        child: ConstrainedBox(
          constraints: BoxConstraints(maxWidth: kIsWeb ? 800 : double.infinity),
          child: Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
                child: TextField(
                  decoration: const InputDecoration(
                    prefixIcon: Icon(Icons.search),
                    hintText: 'Buscar por nombre, modelo o marca',
                  ),
                  onChanged: (v) => setState(() => _busqueda = v),
                ),
              ),
              Expanded(
                child: _loading
                    ? const Center(child: CircularProgressIndicator())
                    : _error != null
                        ? Center(
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Padding(padding: const EdgeInsets.all(16), child: Text(_error!)),
                                ElevatedButton(onPressed: _load, child: const Text('Reintentar')),
                              ],
                            ),
                          )
                        : TabBarView(
                            controller: _pestanas,
                            children: [
                              _Lista(publicados, 'Todavía no hay calzado publicado', _abrir),
                              _Lista(borradores, 'No hay borradores', _abrir),
                              _Lista(pendientes, 'Todo el catálogo tiene publicación', _abrir),
                            ],
                          ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Lista extends StatelessWidget {
  final List<ZapatoPublicable> zapatos;
  final String vacio;
  final ValueChanged<ZapatoPublicable> onTap;
  const _Lista(this.zapatos, this.vacio, this.onTap);

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    // El medidor encabeza la lista para que se desplace con ella en pantallas chicas.
    return ListView.builder(
      padding: const EdgeInsets.all(16),
      itemCount: zapatos.isEmpty ? 2 : zapatos.length + 1,
      itemBuilder: (_, i) {
        if (i == 0) return const CuotaIaCard();
        if (zapatos.isEmpty) {
          return Padding(padding: const EdgeInsets.all(32), child: Center(child: Text(vacio)));
        }
        final z = zapatos[i - 1];
        return NeoCard(
          padding: EdgeInsets.zero,
          margin: const EdgeInsets.only(bottom: 8),
          child: ListTile(
            leading: SizedBox(
              width: 56,
              height: 56,
              child:
                  ZapatoImage(imageUrl: z.fotos.isEmpty ? null : z.fotos.first, height: 56, width: 56, borderRadius: 8),
            ),
            title: Text(z.nombre, style: theme.textTheme.titleMedium),
            subtitle: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('${z.modelo} · ${formatPesoCorto(z.precio)} · ${z.stock} pares'),
                if (z.estado != null) ...[
                  const SizedBox(height: 4),
                  DondeEsta(redes: z.redes, estado: z.estado!),
                ],
                for (final a in z.alertas) Text(a, style: TextStyle(color: theme.colorScheme.error, fontSize: 12)),
              ],
            ),
            trailing: z.estado == null
                ? const Tooltip(message: 'Preparar publicación', child: Icon(Icons.add_circle_outline))
                : const Icon(Icons.chevron_right),
            onTap: () => onTap(z),
          ),
        );
      },
    );
  }
}
