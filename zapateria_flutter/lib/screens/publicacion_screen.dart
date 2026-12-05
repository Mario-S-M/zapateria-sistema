import 'package:zapateria_flutter/utils/confirmar_accion.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:zapateria_flutter/components/color_circle.dart';
import 'package:zapateria_flutter/components/cuota_ia_card.dart';
import 'package:zapateria_flutter/components/neo_style.dart';
import 'package:zapateria_flutter/components/publicar_redes.dart';
import 'package:zapateria_flutter/components/publicacion_badge.dart';
import 'package:zapateria_flutter/components/zapato_image.dart';
import 'package:zapateria_flutter/screens/compartir_grupos_screen.dart';
import 'package:zapateria_flutter/services/api_client.dart';
import 'package:zapateria_flutter/services/publicacion_service.dart';
import 'package:zapateria_flutter/utils/error_utils.dart';
import 'package:zapateria_flutter/utils/price_utils.dart';

/// Revisión de un anuncio: se genera el texto, se corrige, se copia a Marketplace
/// (la publicación es manual) y se marca como publicado.
class PublicacionScreen extends StatefulWidget {
  final String id;
  const PublicacionScreen({super.key, required this.id});

  @override
  State<PublicacionScreen> createState() => _PublicacionScreenState();
}

class _PublicacionScreenState extends State<PublicacionScreen> {
  final _titulo = TextEditingController();
  final _descripcion = TextEditingController();
  final _precio = TextEditingController();
  final _url = TextEditingController();
  PublicacionDetalle? _p;
  String? _ocupado;
  int _foto = 0;
  String? _color;

  @override
  void initState() {
    super.initState();
    _ejecutar('Cargando…', () => publicacionService.getOne(widget.id));
  }

  @override
  void dispose() {
    _titulo.dispose();
    _descripcion.dispose();
    _precio.dispose();
    _url.dispose();
    super.dispose();
  }

  void _aviso(String texto) {
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(texto)));
  }

  Future<void> _ejecutar(String mensaje, Future<PublicacionDetalle> Function() accion, [String? hecho]) async {
    setState(() => _ocupado = mensaje);
    try {
      final p = await accion();
      if (!mounted) return;
      _p = p;
      _titulo.text = p.titulo;
      _descripcion.text = p.descripcion;
      _precio.text = p.precio.toStringAsFixed(p.precio == p.precio.roundToDouble() ? 0 : 2);
      _url.text = p.url;
      if (p.generadoPor == 'local') {
        _aviso('Texto generado con tu Mac (respaldo)');
      } else if (hecho != null) {
        _aviso(hecho);
      }
    } catch (e) {
      _aviso(friendlyError(e));
    }
    if (mounted) setState(() => _ocupado = null);
  }

  Future<void> _compartirEnGrupos() async {
    final p = _p;
    if (p == null) return;
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => CompartirGruposScreen(publicacion: p)));
    if (mounted) await _ejecutar('Cargando…', () => publicacionService.getOne(widget.id));
  }

  /// Lo publicado en Facebook sigue directo a los grupos; después, a «Publicados».
  Future<void> _trasPublicar(List<String> redes) async {
    if (redes.contains('facebook')) await _compartirEnGrupos();
    if (mounted) {
      _volverAPublicados('Publicado en ${redes.map((r) => r == 'facebook' ? 'Facebook' : 'Instagram').join(' e ')}');
    }
  }

  /// Cierra el anuncio y deja la lista en «Publicados».
  void _volverAPublicados(String aviso) {
    _aviso(aviso);
    Navigator.of(context).pop(true);
  }

  Future<PublicacionDetalle> _guardar([EstadoPublicacion? estado]) {
    final precio = double.tryParse(_precio.text.replaceAll(',', '').trim());
    if (precio == null) return Future.error('Escribe un precio válido');
    return publicacionService.actualizar(
      widget.id,
      titulo: _titulo.text.trim(),
      descripcion: _descripcion.text.trim(),
      precio: precio,
      url: _url.text.trim(),
      estado: estado,
    );
  }

  Future<void> _generar() async {
    final seguir = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Generar texto con IA'),
        content: const Text('Se reemplazan el título y la descripción actuales.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          ElevatedButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Generar')),
        ],
      ),
    );
    if (seguir == true) {
      await _ejecutar('Redactando con IA…', () => publicacionService.generar(widget.id));
    }
  }

  Future<void> _copiar(TextEditingController c, String que) async {
    await Clipboard.setData(ClipboardData(text: c.text));
    _aviso('$que copiado');
  }

  Future<void> _copiarTodo() async {
    await Clipboard.setData(ClipboardData(text: '${_titulo.text}\n\$${_precio.text}\n\n${_descripcion.text}'));
    _aviso('Anuncio completo copiado');
  }

  Future<void> _abrirUrl(String url) async {
    if (!await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication)) {
      _aviso('No se pudo abrir el enlace');
    }
  }

  String _urlFoto(String foto) {
    var ruta = foto.startsWith('http') ? Uri.parse(foto).path : foto;
    ruta = ruta.replaceFirst(RegExp(r'^/'), '').replaceFirst(RegExp(r'^api/'), '');
    final url = '$baseUrl/$ruta';
    return kIsWeb ? Uri.base.resolve(url).toString() : url;
  }

  static String _talla(double t) => t == t.roundToDouble() ? '${t.toInt()}' : '$t';

  Widget _campo(TextEditingController c, String etiqueta, {int lineas = 1, int? maximo, TextInputType? teclado, String? prefijo}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: TextField(
        controller: c,
        minLines: lineas,
        maxLines: lineas == 1 ? 1 : 18,
        maxLength: maximo,
        keyboardType: teclado,
        decoration: InputDecoration(
          labelText: etiqueta,
          prefixText: prefijo,
          alignLabelWithHint: true,
          suffixIcon: IconButton(
            tooltip: 'Copiar ${etiqueta.toLowerCase()}',
            icon: const Icon(Icons.copy, size: 20),
            onPressed: () => _copiar(c, etiqueta),
          ),
        ),
      ),
    );
  }

  Widget _seccion(String titulo, List<Widget> hijos, {Widget? accion}) {
    return NeoCard(
      padding: const EdgeInsets.all(16),
      margin: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(titulo, style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
              ),
              if (accion != null) accion,
            ],
          ),
          const SizedBox(height: 12),
          ...hijos,
        ],
      ),
    );
  }

  Widget _fotos(PublicacionDetalle p) {
    final t = NeoTheme.of(context);
    final actual = p.fotos.isEmpty ? null : p.fotos[_foto.clamp(0, p.fotos.length - 1)];
    return NeoCard(
      padding: const EdgeInsets.all(12),
      margin: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AspectRatio(
            aspectRatio: 1,
            child: LayoutBuilder(
              builder: (_, c) => ZapatoImage(imageUrl: actual, height: c.maxHeight, width: c.maxWidth, borderRadius: 8, fit: BoxFit.contain),
            ),
          ),
          if (p.fotos.length > 1) ...[
            const SizedBox(height: 8),
            SizedBox(
              height: 64,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: p.fotos.length,
                separatorBuilder: (_, __) => const SizedBox(width: 8),
                itemBuilder: (_, i) => GestureDetector(
                  onTap: () => setState(() => _foto = i),
                  child: Container(
                    padding: const EdgeInsets.all(2),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: i == _foto ? t.accent : t.border, width: i == _foto ? 2 : 1),
                    ),
                    child: ZapatoImage(imageUrl: p.fotos[i], height: 58, width: 58, borderRadius: 6),
                  ),
                ),
              ),
            ),
          ],
          if (actual != null)
            TextButton.icon(
              onPressed: () => _abrirUrl(_urlFoto(actual)),
              icon: const Icon(Icons.download_outlined),
              label: const Text('Abrir foto para guardarla'),
            ),
        ],
      ),
    );
  }

  /// Un color a la vez, con sus tallas agrupadas por precio.
  Widget _existencias(PublicacionDetalle p) {
    final theme = Theme.of(context);
    final t = NeoTheme.of(context);
    if (p.colores.isEmpty) {
      return _seccion('Existencias', const [Text('Sin colores ni existencias registradas')]);
    }
    final actual = p.colores.firstWhere(
      (c) => c.color.nombre == _color,
      orElse: () => p.colores.firstWhere((c) => c.pares > 0, orElse: () => p.colores.first),
    );
    final cantidades = {for (final x in actual.tallas) x.talla: x.cantidad};
    final grupos = [
      for (final g in p.precios)
        (precio: g.precio, tallas: g.tallas.where(cantidades.containsKey).toList()),
    ].where((g) => g.tallas.isNotEmpty);

    return _seccion('Existencias · ${p.stock} pares', [
      Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          for (final c in p.colores)
            ChoiceChip(
              selected: c == actual,
              showCheckmark: false,
              selectedColor: t.accentSoft,
              side: BorderSide(color: c == actual ? t.accent : t.border, width: c == actual ? 1.5 : 1),
              avatar: ColorCircle(color: c.color, size: 18),
              label: Text('${c.color.nombre} · ${c.pares}'),
              onSelected: (_) => setState(() => _color = c.color.nombre),
            ),
        ],
      ),
      const SizedBox(height: 8),
      if (actual.pares == 0)
        Padding(
          padding: const EdgeInsets.only(top: 8),
          child: Text('Color agotado', style: TextStyle(color: theme.colorScheme.error)),
        ),
      for (final g in grupos)
        Padding(
          padding: const EdgeInsets.only(top: 10),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(
                width: 58,
                child: Padding(
                  padding: const EdgeInsets.only(top: 5),
                  child: Text(formatPesoCorto(g.precio), style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700)),
                ),
              ),
              Expanded(
                child: Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [for (final talla in g.tallas) _pastilla(talla, cantidades[talla]!)],
                ),
              ),
            ],
          ),
        ),
      if (actual.tallas.any((x) => x.cantidad > 1))
        Padding(
          padding: const EdgeInsets.only(top: 10),
          child: Text('×2 indica que hay dos pares de esa talla', style: theme.textTheme.bodySmall?.copyWith(color: t.muted)),
        ),
    ]);
  }

  Widget _pastilla(double talla, int cantidad) {
    final t = NeoTheme.of(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: t.border),
      ),
      child: Text.rich(
        TextSpan(
          text: _talla(talla),
          style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13, color: t.ink),
          children: [
            if (cantidad > 1)
              TextSpan(text: '  ×$cantidad', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: t.accent)),
          ],
        ),
      ),
    );
  }

  Widget _anuncio(PublicacionDetalle p) {
    final libre = _ocupado == null;
    return Column(
      children: [
        const CuotaIaCard(),
        _seccion(
          'Texto del anuncio',
          [
            if (_ocupado != null) ...[
              Text(_ocupado!),
              const SizedBox(height: 6),
              const LinearProgressIndicator(),
              const SizedBox(height: 12),
            ],
            _campo(_titulo, 'Título', maximo: 100),
            _campo(_precio, 'Precio', prefijo: '\$ ', teclado: const TextInputType.numberWithOptions(decimal: true)),
            _campo(_descripcion, 'Descripción', lineas: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                ElevatedButton.icon(
                  onPressed: libre ? _generar : null,
                  icon: const Icon(Icons.auto_awesome),
                  label: const Text('Generar con IA'),
                ),
                OutlinedButton.icon(
                  onPressed: _copiarTodo,
                  icon: const Icon(Icons.copy_all),
                  label: const Text('Copiar todo'),
                ),
                OutlinedButton.icon(
                  onPressed: libre ? () => _ejecutar('Guardando…', _guardar, 'Guardado') : null,
                  icon: const Icon(Icons.save_outlined),
                  label: const Text('Guardar'),
                ),
              ],
            ),
          ],
          accion: PublicacionChip(estado: p.estado),
        ),
        if (p.porVerificar.isNotEmpty)
          _seccion('Confirma antes de publicar', [
            for (final d in p.porVerificar)
              Padding(padding: const EdgeInsets.only(bottom: 4), child: Text('• $d')),
          ]),
        _seccion('Facebook e Instagram', [
          PublicarRedes(
            publicacion: p,
            guardar: _guardar,
            alRevisar: () =>
                _ejecutar('Guardando…', () => _guardar(EstadoPublicacion.revisada), 'Marcado como revisado'),
            alPublicar: _trasPublicar,
            alCompartir: _compartirEnGrupos,
            alCambiar: (nueva) {
              if (mounted) setState(() => _p = nueva);
            },
          ),
        ]),
        _seccion('Marketplace (a mano)', [
          Text(switch (p.estado) {
            EstadoPublicacion.borrador => 'Revisa el texto y márcalo como revisado.',
            EstadoPublicacion.revisada => 'Copia el anuncio, súbelo a Marketplace y pega aquí su enlace.',
            EstadoPublicacion.publicada => 'Este calzado está publicado.',
            EstadoPublicacion.pausada => 'El anuncio está pausado.',
          }),
          const SizedBox(height: 12),
          if (p.estado != EstadoPublicacion.borrador) _campo(_url, 'Enlace del anuncio'),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              if (p.estado == EstadoPublicacion.borrador)
                ElevatedButton.icon(
                  onPressed: libre ? () => _ejecutar('Guardando…', () => _guardar(EstadoPublicacion.revisada), 'Marcado como revisado') : null,
                  icon: const Icon(Icons.check),
                  label: const Text('Ya lo revisé'),
                ),
              if (p.estado != EstadoPublicacion.borrador)
                OutlinedButton.icon(
                  onPressed: () => _abrirUrl('https://www.facebook.com/marketplace/create/item'),
                  icon: const Icon(Icons.open_in_new),
                  label: const Text('Abrir Marketplace'),
                ),
              if (p.estado == EstadoPublicacion.revisada || p.estado == EstadoPublicacion.pausada)
                ElevatedButton.icon(
                  onPressed: libre
                      ? () async {
                          if (!await confirmarAccion(context, 'Marcar como publicado') || !mounted) return;
                          await _ejecutar('Guardando…', () => _guardar(EstadoPublicacion.publicada));
                          if (mounted && _p?.estado == EstadoPublicacion.publicada) {
                            _volverAPublicados('Marcado como publicado');
                          }
                        }
                      : null,
                  icon: const Icon(Icons.storefront),
                  label: const Text('Marcar publicado'),
                ),
              if (p.estado == EstadoPublicacion.publicada)
                OutlinedButton.icon(
                  onPressed: libre ? () => _ejecutar('Guardando…', () => _guardar(EstadoPublicacion.pausada), 'Marcado como pausado') : null,
                  icon: const Icon(Icons.pause),
                  label: const Text('Marcar pausado'),
                ),
            ],
          ),
        ]),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final p = _p;
    return Scaffold(
      appBar: AppBar(title: Text(p?.zapatoNombre ?? 'Publicación')),
      body: p == null
          ? Center(
              child: _ocupado != null
                  ? const CircularProgressIndicator()
                  : ElevatedButton(
                      onPressed: () => _ejecutar('Cargando…', () => publicacionService.getOne(widget.id)),
                      child: const Text('Reintentar'),
                    ),
            )
          : LayoutBuilder(
              builder: (context, c) {
                final avisos = [
                  for (final a in p.alertas)
                    NeoCard(
                      margin: const EdgeInsets.only(bottom: 12),
                      child: Row(children: [
                        Icon(Icons.warning_amber_rounded, color: Theme.of(context).colorScheme.error),
                        const SizedBox(width: 8),
                        Expanded(child: Text(a)),
                      ]),
                    ),
                ];
                final producto = [_fotos(p), _existencias(p)];
                return SingleChildScrollView(
                  padding: const EdgeInsets.all(16),
                  child: Center(
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 1100),
                      child: Column(
                        children: [
                          ...avisos,
                          if (c.maxWidth >= 850)
                            Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                SizedBox(width: 380, child: Column(children: producto)),
                                const SizedBox(width: 16),
                                Expanded(child: _anuncio(p)),
                              ],
                            )
                          else ...[
                            ...producto,
                            _anuncio(p),
                          ],
                        ],
                      ),
                    ),
                  ),
                );
              },
            ),
    );
  }
}
