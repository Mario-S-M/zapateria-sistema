import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:zapateria_flutter/components/color_circle.dart';
import 'package:zapateria_flutter/components/neo_style.dart';
import 'package:zapateria_flutter/components/zapato_image.dart';
import 'package:zapateria_flutter/models/models.dart';
import 'package:zapateria_flutter/services/inventario_service.dart';
import 'package:zapateria_flutter/utils/price_utils.dart';
import 'package:zapateria_flutter/utils/seleccion_agregar.dart';
import 'package:zapateria_flutter/utils/talla_converter.dart';
import 'package:zapateria_flutter/utils/tallas_zapato.dart';

typedef AgregarAlCarrito = void Function(
  List<({String? colorId, String? colorNombre, double talla, int cantidad})> lineas,
);

/// Hoja para agregar un calzado al carrito. Cada línea es un color en una talla, así que se pueden
/// llevar varios colores y tallas a la vez. Muestra el precio y los pares que quedan.
/// [tallaInicial] deja lista una talla (por ejemplo la detectada al escanear).
Future<void> showAgregarAlCarrito(
  BuildContext context, {
  required ZapatoModel zapato,
  required TipoPrecio tipoPrecio,
  required AgregarAlCarrito onAdd,
  double? tallaInicial,
}) {
  return showModalBottomSheet(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    showDragHandle: true,
    constraints: const BoxConstraints(maxWidth: 560),
    builder: (_) => _AgregarSheet(
      zapato: zapato,
      tipoPrecio: tipoPrecio,
      onAdd: onAdd,
      tallaInicial: tallaInicial,
    ),
  );
}

String _num(double v) => v == v.truncateToDouble() ? v.toInt().toString() : v.toString();

class _AgregarSheet extends StatefulWidget {
  final ZapatoModel zapato;
  final TipoPrecio tipoPrecio;
  final AgregarAlCarrito onAdd;
  final double? tallaInicial;

  const _AgregarSheet({
    required this.zapato,
    required this.tipoPrecio,
    required this.onAdd,
    this.tallaInicial,
  });

  @override
  State<_AgregarSheet> createState() => _AgregarSheetState();
}

class _AgregarSheetState extends State<_AgregarSheet> {
  // Se crea vacío al abrir y se reemplaza cuando llega el inventario.
  late SeleccionAgregar _sel;
  bool _cargando = true;
  SistemaTalla _sistema = SistemaTalla.mx;

  ZapatoModel get _z => widget.zapato;
  List<double> get _tallas => tallasDelZapato(_z.medidaInicio, _z.medidaFin);
  // US en tallas infantiles da números negativos, así que solo se ofrece cuando tiene sentido.
  bool get _ofreceUs => mxToUs(_z.medidaInicio.toDouble()) >= 1;

  @override
  void initState() {
    super.initState();
    _sel = SeleccionAgregar(inventario: const [], colorIds: _z.colores.map((c) => c.colorId).toList());
    _cargar();
  }

  Future<void> _cargar() async {
    List<InventarioItemModel> items = const [];
    try {
      items = await inventarioService.getByZapato(_z.id);
    } catch (_) {}
    if (!mounted) return;
    setState(() {
      _sel = SeleccionAgregar(inventario: items, colorIds: _z.colores.map((c) => c.colorId).toList())
        ..colorInicial();
      if (widget.tallaInicial != null) _sel.prepararTalla(widget.tallaInicial!);
      _cargando = false;
      _dialInicial();
    });
  }

  double _precio(double talla) {
    switch (widget.tipoPrecio) {
      case TipoPrecio.publico:
        return _z.getPrecioPublicoForTalla(talla);
      case TipoPrecio.mayorista:
        return _z.getPrecioCompraForTalla(talla) * 1.3;
      case TipoPrecio.inversionista:
        return _z.getPrecioCompraForTalla(talla) * 1.2;
    }
  }

  bool get _precioVaria => _tallas.map(_precio).toSet().length > 1;

  String _etiquetaTalla(double mx) {
    switch (_sistema) {
      case SistemaTalla.eu:
        return _num(mxToEu(mx));
      case SistemaTalla.us:
        return _num(mxToUs(mx));
      default:
        return _num(mx);
    }
  }

  void _toque(VoidCallback cambio) {
    HapticFeedback.selectionClick();
    setState(cambio);
  }

  String? _nombreColor(String? id) =>
      id == null ? null : _z.colores.where((c) => c.colorId == id).map((c) => c.color.nombre).firstOrNull;

  void _agregar() {
    final lineas = [
      for (final e in _sel.lineas.entries)
        (colorId: e.key.color, colorNombre: _nombreColor(e.key.color), talla: e.key.talla, cantidad: e.value),
    ];
    Navigator.pop(context);
    widget.onAdd(lineas);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final t = NeoTheme.of(context);
    final altoMax = MediaQuery.of(context).size.height * 0.92;

    return ConstrainedBox(
      constraints: BoxConstraints(maxHeight: altoMax),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (_cargando) const LinearProgressIndicator(minHeight: 2),
          Flexible(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _encabezado(theme, t),
                  if (_z.colores.isNotEmpty) ...[
                    const SizedBox(height: 18),
                    Text('Color', style: theme.textTheme.titleSmall),
                    const SizedBox(height: 8),
                    Wrap(spacing: 8, runSpacing: 8, children: [for (final c in _z.colores) _chipColor(c, theme, t)]),
                  ],
                  const SizedBox(height: 18),
                  _selectorTalla(theme, t),
                  if (!_cargando && _sel.sinInventario) ...[
                    const SizedBox(height: 8),
                    Text('Este producto no tiene inventario registrado: no se controla el stock.',
                        style: theme.textTheme.bodySmall),
                  ],
                  if (_sel.lineas.isNotEmpty) ...[
                    const SizedBox(height: 14),
                    _resumen(theme, t),
                  ],
                ],
              ),
            ),
          ),
          _pie(theme, t),
        ],
      ),
    );
  }

  Widget _encabezado(ThemeData theme, NeoTheme t) {
    final foto = _z.fotos.isNotEmpty ? _z.fotos.first : _z.foto;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (foto != null && foto.isNotEmpty)
          ClipRRect(
            borderRadius: BorderRadius.circular(8),
            child: SizedBox(width: 56, height: 56, child: ZapatoImage(imageUrl: foto, height: 56, width: 56, borderRadius: 0)),
          ),
        if (foto != null && foto.isNotEmpty) const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(_z.nombre, style: theme.textTheme.titleLarge, maxLines: 2, overflow: TextOverflow.ellipsis),
              const SizedBox(height: 2),
              Text('${_z.modelo}  ·  Tallas ${_z.rangoTallas}', style: theme.textTheme.bodySmall),
              if (!_precioVaria)
                Padding(
                  padding: const EdgeInsets.only(top: 4),
                  child: Text(formatPesoCorto(_precio(_tallas.first)),
                      style: theme.textTheme.titleMedium?.copyWith(color: t.accent, fontWeight: FontWeight.w700)),
                ),
              if (_z.horma != Horma.normal)
                Padding(
                  padding: const EdgeInsets.only(top: 4),
                  child: Text('Horma ${_z.horma.label.toLowerCase()}',
                      style: theme.textTheme.bodySmall?.copyWith(fontWeight: FontWeight.w600)),
                ),
            ],
          ),
        ),
        IconButton(
          icon: const Icon(Icons.close),
          tooltip: 'Cerrar',
          onPressed: () => Navigator.pop(context),
        ),
      ],
    );
  }

  Widget _selectorSistema(NeoTheme t) {
    final opciones = [SistemaTalla.mx, SistemaTalla.eu, if (_ofreceUs) SistemaTalla.us];
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (final s in opciones)
          Padding(
            padding: const EdgeInsets.only(left: 4),
            child: InkWell(
              borderRadius: BorderRadius.circular(8),
              onTap: () => setState(() {
                _sistema = s;
                _ponerDial(_dial);
              }),
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                decoration: BoxDecoration(
                  color: _sistema == s ? t.accentSoft : Colors.transparent,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(s.label,
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: _sistema == s ? t.accent : t.muted,
                    )),
              ),
            ),
          ),
      ],
    );
  }

  Widget _chipColor(ZapatoColorModel zc, ThemeData theme, NeoTheme t) {
    final id = zc.colorId;
    final elegido = _sel.color == id;
    final habilitado = _cargando || _sel.colorHabilitado(id);
    // Atenuado si en la talla que se está mirando este color no tiene pares.
    final sinEsaTalla = !_cargando && _dial != null && !_sel.tallaHabilitada(id, _dial!);
    final lleva = _sel.llevaColor(id);
    final pares = _cargando || _sel.sinInventario ? null : _sel.stockColor(id);
    return Opacity(
      opacity: !habilitado ? 0.35 : (sinEsaTalla && !elegido ? 0.55 : 1),
      child: InkWell(
        borderRadius: BorderRadius.circular(10),
        onTap: !habilitado
            ? null
            : () {
                HapticFeedback.selectionClick();
                setState(() {
                  _sel.elegirColor(id);
                  _acomodarDial();
                });
              },
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 160),
          constraints: const BoxConstraints(minHeight: 44),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          decoration: BoxDecoration(
            color: elegido ? t.accentSoft : t.paper,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: elegido ? t.accent : t.border, width: elegido ? 2 : 1),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              ColorCircle(color: zc.color, size: 20),
              const SizedBox(width: 8),
              Text(zc.color.nombre,
                  style: theme.textTheme.bodyMedium?.copyWith(
                      color: t.ink, fontWeight: elegido ? FontWeight.w700 : FontWeight.w500)),
              if (lleva > 0) ...[
                const SizedBox(width: 8),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                  decoration: BoxDecoration(color: t.accent, borderRadius: BorderRadius.circular(10)),
                  child: Text('$lleva',
                      style: TextStyle(color: t.onAccent, fontSize: 11, fontWeight: FontWeight.w700)),
                ),
              ] else if (pares != null) ...[
                const SizedBox(width: 6),
                Text('$pares', style: theme.textTheme.bodySmall),
              ],
            ],
          ),
        ),
      ),
    );
  }

  // ── Selector de talla: un solo control en lugar de una cuadrícula de botones ──

  double? _dial;
  final _tallaCtrl = TextEditingController();
  final _tallaFoco = FocusNode();

  @override
  void dispose() {
    _tallaCtrl.dispose();
    _tallaFoco.dispose();
    super.dispose();
  }

  bool _habilitada(double talla) => _cargando || _sel.tallaHabilitada(_sel.color, talla);

  /// Al cambiar de color, si la talla que se miraba no existe en él, pasa a la más cercana que sí.
  void _acomodarDial() {
    final d = _dial;
    if (d == null || _habilitada(d)) return;
    final lista = _tallas;
    final i = lista.indexOf(d);
    for (var k = 1; k < lista.length; k++) {
      for (final j in [i + k, i - k]) {
        if (j >= 0 && j < lista.length && _habilitada(lista[j])) {
          _ponerDial(lista[j]);
          return;
        }
      }
    }
  }

  void _ponerDial(double? talla) {
    _dial = talla;
    _tallaCtrl.text = talla == null ? '' : _etiquetaTalla(talla);
  }

  /// La talla en la que arranca el selector: la escaneada, o la primera que sí hay.
  void _dialInicial() {
    final inicial = widget.tallaInicial;
    if (inicial != null && _tallas.contains(inicial)) {
      _ponerDial(inicial);
      return;
    }
    _ponerDial(_tallas.cast<double?>().firstWhere((x) => _habilitada(x!), orElse: () => null));
  }

  /// Salta a la talla anterior/siguiente que se pueda elegir (se saltan las agotadas).
  void _mover(int paso) {
    final lista = _tallas;
    var i = _dial == null ? (paso > 0 ? -1 : lista.length) : lista.indexOf(_dial!);
    for (i += paso; i >= 0 && i < lista.length; i += paso) {
      if (_habilitada(lista[i])) {
        HapticFeedback.selectionClick();
        setState(() => _ponerDial(lista[i]));
        return;
      }
    }
  }

  bool _hayMas(int paso) {
    final lista = _tallas;
    var i = _dial == null ? (paso > 0 ? -1 : lista.length) : lista.indexOf(_dial!);
    for (i += paso; i >= 0 && i < lista.length; i += paso) {
      if (_habilitada(lista[i])) return true;
    }
    return false;
  }

  /// El vendedor teclea la talla: si existe, el selector se mueve a ella.
  void _tecleada(String texto) {
    final limpio = texto.trim().replaceAll(',', '.');
    for (final talla in _tallas) {
      if (_etiquetaTalla(talla) == limpio || _num(double.tryParse(limpio) ?? -1) == _etiquetaTalla(talla)) {
        setState(() => _dial = talla);
        return;
      }
    }
    setState(() => _dial = null);
  }

  Widget _selectorTalla(ThemeData theme, NeoTheme t) {
    final talla = _dial;
    final color = _sel.color;
    final cantidad = talla == null ? 0 : _sel.pares(color, talla);
    final habilitada = talla != null && _habilitada(talla);
    final stock = talla == null || _cargando || _sel.sinInventario ? null : _sel.stock(color, talla);
    final tope = talla == null ? 0 : _sel.stockMaximo(color, talla);
    final colorNombre = _nombreColor(color);
    final enOtros = talla == null
        ? const <String>[]
        : [
            for (final c in _z.colores)
              if (c.colorId != color && _sel.tallaHabilitada(c.colorId, talla)) c.color.nombre,
          ];

    String detalle;
    if (talla == null) {
      detalle = _tallaCtrl.text.isEmpty ? 'Elige una talla' : 'Esa talla no existe en este calzado';
    } else if (!habilitada) {
      detalle = colorNombre == null ? 'Sin stock' : 'Sin stock en $colorNombre';
      if (enOtros.isNotEmpty) detalle += ' · hay en ${enOtros.join(', ')}';
    } else {
      detalle = [
        formatPesoCorto(_precio(talla)),
        if (stock != null) '$stock disp.',
      ].join('  ·  ');
    }

    return Container(
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 12),
      decoration: BoxDecoration(
        color: t.paper,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: t.border),
      ),
      child: Column(
        children: [
          Row(
            children: [
              Text(colorNombre == null ? 'Talla' : 'Talla en $colorNombre', style: theme.textTheme.titleSmall),
              const Spacer(),
              _selectorSistema(t),
            ],
          ),
          const SizedBox(height: 6),
          Row(
            children: [
              NeoIconButton(
                icon: Icons.chevron_left,
                tooltip: 'Talla anterior',
                size: 48,
                onTap: _hayMas(-1) ? () => _mover(-1) : null,
              ),
              Expanded(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    TextField(
                      controller: _tallaCtrl,
                      focusNode: _tallaFoco,
                      textAlign: TextAlign.center,
                      keyboardType: const TextInputType.numberWithOptions(decimal: true),
                      inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9.,]'))],
                      style: theme.textTheme.headlineMedium?.copyWith(
                        fontWeight: FontWeight.w700,
                        color: habilitada ? t.ink : t.muted,
                        fontFeatures: const [FontFeature.tabularFigures()],
                      ),
                      decoration: const InputDecoration(
                        isDense: true,
                        border: InputBorder.none,
                        enabledBorder: InputBorder.none,
                        focusedBorder: InputBorder.none,
                        filled: false,
                        hintText: '—',
                      ),
                      onChanged: _tecleada,
                      onTap: () => _tallaCtrl.selection =
                          TextSelection(baseOffset: 0, extentOffset: _tallaCtrl.text.length),
                    ),
                    Text(
                      detalle,
                      textAlign: TextAlign.center,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: habilitada ? t.accent : t.muted,
                        fontWeight: habilitada ? FontWeight.w600 : FontWeight.w400,
                      ),
                    ),
                  ],
                ),
              ),
              NeoIconButton(
                icon: Icons.chevron_right,
                tooltip: 'Talla siguiente',
                size: 48,
                onTap: _hayMas(1) ? () => _mover(1) : null,
              ),
            ],
          ),
          const SizedBox(height: 12),
          Container(height: 1, color: t.border),
          const SizedBox(height: 10),
          Row(
            children: [
              Text('Pares', style: theme.textTheme.titleSmall),
              const Spacer(),
              _boton(Icons.remove, 'Quitar un par',
                  talla != null && cantidad > 0 ? () => _toque(() => _sel.quitarUnPar((color: color, talla: talla))) : null, t),
              SizedBox(
                width: 56,
                child: Text('$cantidad',
                    textAlign: TextAlign.center,
                    style: theme.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w700)),
              ),
              _boton(Icons.add, 'Agregar un par',
                  talla != null && habilitada && cantidad < tope ? () => _toque(() => _sel.agregar(talla)) : null, t),
            ],
          ),
        ],
      ),
    );
  }

  /// Lo ya elegido, con su color: "Negro 23 ×1", "Marino 24 ×1". Tocar uno lleva el selector ahí.
  Widget _resumen(ThemeData theme, NeoTheme t) {
    return Wrap(
      spacing: 6,
      runSpacing: 6,
      crossAxisAlignment: WrapCrossAlignment.center,
      children: [
        Text('Llevas:', style: theme.textTheme.bodySmall),
        for (final e in _sel.lineas.entries)
          InkWell(
            borderRadius: BorderRadius.circular(8),
            onTap: () => setState(() {
              if (e.key.color != null) _sel.elegirColor(e.key.color!);
              _ponerDial(e.key.talla);
            }),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(
                color: _sel.color == e.key.color && _dial == e.key.talla ? t.accentSoft : t.paper,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(
                    color: _sel.color == e.key.color && _dial == e.key.talla ? t.accent : t.border),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (e.key.color != null)
                    ...[
                      ColorCircle(color: _z.colores.firstWhere((c) => c.colorId == e.key.color).color, size: 14),
                      const SizedBox(width: 6),
                    ],
                  Text(
                    '${_nombreColor(e.key.color) ?? ''} ${_etiquetaTalla(e.key.talla)} ×${e.value}'.trim(),
                    style: theme.textTheme.bodySmall?.copyWith(color: t.ink, fontWeight: FontWeight.w700),
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }

  Widget _boton(IconData icono, String tooltip, VoidCallback? onTap, NeoTheme t) =>
      NeoIconButton(icon: icono, tooltip: tooltip, size: 40, onTap: onTap);

  Widget _pie(ThemeData theme, NeoTheme t) {
    final pendiente = _cargando || _sel.totalPares > 0 ? null : 'Suma al menos un par';
    final total = _sel.total(_precio);
    return Container(
      padding: EdgeInsets.fromLTRB(20, 12, 20, 14 + MediaQuery.of(context).padding.bottom * 0),
      decoration: BoxDecoration(
        color: t.paper,
        border: Border(top: BorderSide(color: t.border)),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                if (_sel.totalPares > 0)
                  Text(formatPesoCorto(total),
                      style: theme.textTheme.titleLarge?.copyWith(color: t.accent, fontWeight: FontWeight.w700))
                else
                  Text('Sin selección', style: theme.textTheme.titleMedium?.copyWith(color: t.muted)),
                Text(
                  pendiente ?? '${_sel.totalPares} ${_sel.totalPares == 1 ? 'par' : 'pares'}',
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: pendiente != null && _sel.totalPares > 0 ? t.accent : t.muted,
                    fontWeight: pendiente != null && _sel.totalPares > 0 ? FontWeight.w600 : FontWeight.w400,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 12),
          SizedBox(
            height: 50,
            child: ElevatedButton.icon(
              onPressed: _cargando || !_sel.puedeAgregar ? null : _agregar,
              icon: const Icon(Icons.add_shopping_cart, size: 20),
              label: const Text('Agregar al carrito'),
              style: ElevatedButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 18)),
            ),
          ),
        ],
      ),
    );
  }
}
