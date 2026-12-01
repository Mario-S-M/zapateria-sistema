import 'dart:ui' show FontFeature;
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:zapateria_flutter/models/models.dart';
import 'package:zapateria_flutter/providers/cart_provider.dart';
import 'package:zapateria_flutter/services/zapato_service.dart';
import 'package:zapateria_flutter/utils/price_utils.dart';
import 'package:zapateria_flutter/components/image_picker_component.dart';
import 'package:zapateria_flutter/screens/zapato_form_screen.dart';
import 'package:zapateria_flutter/screens/inventario_screen.dart';
import 'package:zapateria_flutter/services/inventario_service.dart';
import 'package:zapateria_flutter/utils/talla_converter.dart';
import 'package:zapateria_flutter/utils/tallas_zapato.dart';
import 'package:zapateria_flutter/utils/tarifas_talla.dart';
import 'package:zapateria_flutter/utils/busqueda_guardada.dart';
import 'package:zapateria_flutter/components/zapato_image.dart';
import 'package:zapateria_flutter/components/etiqueta_sheet.dart';
import 'package:zapateria_flutter/components/color_circle.dart';
import 'package:zapateria_flutter/components/neo_style.dart';
import 'package:zapateria_flutter/services/categoria_service.dart';
import 'package:zapateria_flutter/services/inversionista_service.dart';

class ZapatosScreen extends StatefulWidget {
  const ZapatosScreen({super.key});

  @override
  State<ZapatosScreen> createState() => _ZapatosScreenState();
}

class _ZapatosScreenState extends State<ZapatosScreen> {
  List<ZapatoModel> _zapatos = [];
  List<ZapatoModel> _filtered = [];
  bool _loading = true;
  String? _error;
  String _searchQuery = '';
  final TextEditingController _searchController = TextEditingController();
  int _page = 0;
  static const int _perPage = 12;
  final ScrollController _scrollController = ScrollController();

  // Filter state
  String? _filterCategoriaId;
  String? _filterInversionistaId;
  double? _filterPrecioMin;
  double? _filterPrecioMax;
  final Set<int> _filterTallas = {};
  bool? _filterConExistencias;

  List<CategoriaModel> _categorias = [];
  List<InversionistaModel> _inversionistas = [];
  Map<String, int> _stockPorZapato = {};
  bool _stockLoaded = false;
  bool _loadingStock = false;

  @override
  void initState() {
    super.initState();
    _restoreSearch();
    _loadZapatos();
    _loadCatalogs();
  }

  /// Recupera lo que se había buscado, para que no se borre al recargar la página.
  Future<void> _restoreSearch() async {
    final guardada = await BusquedaGuardada.leer();
    if (!mounted || guardada.isEmpty) return;
    _searchController.text = guardada;
    _searchQuery = guardada;
    if (_zapatos.isNotEmpty) _applyFilter();
    setState(() {});
  }

  void _setSearch(String v) {
    setState(() => _searchQuery = v);
    _applyFilter();
    BusquedaGuardada.guardar(v);
  }

  Future<void> _loadZapatos() async {
    setState(() { _loading = true; _error = null; });
    try {
      _zapatos = await zapatoService.getAll();
      _applyFilter();
    } catch (e) {
      debugPrint('Error: $e');
      if (mounted) setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _applyFilter() {
    _filtered = _zapatos.where((z) {
      final q = _searchQuery.toLowerCase();
      if (q.isNotEmpty &&
          !z.nombre.toLowerCase().contains(q) &&
          !z.modelo.toLowerCase().contains(q) &&
          !z.codigoBarras.contains(_searchQuery)) return false;
      if (_filterCategoriaId != null && z.categoriaId != _filterCategoriaId) return false;
      if (_filterInversionistaId != null) {
        if (_filterInversionistaId == 'NONE') {
          if (z.inversionistaId != null) return false;
        } else if (z.inversionistaId != _filterInversionistaId) return false;
      }
      if (_filterPrecioMin != null && z.precioPublico < _filterPrecioMin!) return false;
      if (_filterPrecioMax != null && z.precioPublico > _filterPrecioMax!) return false;
      if (_filterTallas.isNotEmpty &&
          !_filterTallas.any((t) => t >= z.medidaInicio && t <= z.medidaFin)) return false;
      if (_filterConExistencias != null && _stockLoaded) {
        final stock = _stockPorZapato[z.id] ?? 0;
        if (_filterConExistencias! && stock <= 0) return false;
        if (!_filterConExistencias! && stock > 0) return false;
      }
      return true;
    }).toList();
    _page = 0;
  }

  List<ZapatoModel> get _paginated => _filtered.skip(_page * _perPage).take(_perPage).toList();
  int get _totalPages => (_filtered.length / _perPage).ceil();

  void _goToPage(int page) {
    setState(() => _page = page);
    _scrollController.animateTo(0, duration: const Duration(milliseconds: 300), curve: Curves.easeOut);
  }

  @override
  void dispose() {
    _scrollController.dispose();
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _handleRefresh() async {
    await _loadZapatos();
    if (mounted) setState(() {});
  }

  Future<void> _loadCatalogs() async {
    try {
      final results = await Future.wait([categoriaService.getAll(), inversionistaService.getAll()]);
      if (mounted) setState(() {
        _categorias = results[0] as List<CategoriaModel>;
        _inversionistas = results[1] as List<InversionistaModel>;
      });
    } catch (_) {}
  }

  Future<void> _loadStock() async {
    if (_stockLoaded || _loadingStock) return;
    setState(() => _loadingStock = true);
    try {
      final items = await inventarioService.getAll();
      final map = <String, int>{};
      for (final item in items) {
        map[item.zapatoId] = (map[item.zapatoId] ?? 0) + item.cantidad;
      }
      if (mounted) {
        _stockPorZapato = map;
        _stockLoaded = true;
        _applyFilter();
        setState(() {});
      }
    } catch (_) {
    } finally {
      if (mounted) setState(() => _loadingStock = false);
    }
  }

  bool get _hasActiveFilters =>
      _filterCategoriaId != null ||
      _filterInversionistaId != null ||
      _filterPrecioMin != null ||
      _filterPrecioMax != null ||
      _filterTallas.isNotEmpty ||
      _filterConExistencias != null;

  void _clearAllFilters() {
    _filterCategoriaId = null;
    _filterInversionistaId = null;
    _filterPrecioMin = null;
    _filterPrecioMax = null;
    _filterTallas.clear();
    _filterConExistencias = null;
    _applyFilter();
    setState(() {});
  }

  double get _minPrecioGlobal => _zapatos.isEmpty
      ? 0
      : _zapatos.map((z) => z.precioPublico).reduce((a, b) => a < b ? a : b);
  double get _maxPrecioGlobal => _zapatos.isEmpty
      ? 10000
      : _zapatos.map((z) => z.precioPublico).reduce((a, b) => a > b ? a : b);

  Set<int> get _allTallas {
    final s = <int>{};
    for (final z in _zapatos) {
      for (int t = z.medidaInicio; t <= z.medidaFin; t++) s.add(t);
    }
    return s;
  }

  void _showFilterSheet() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (_) => _FilterSheet(
        categorias: _categorias,
        inversionistas: _inversionistas,
        allTallas: _allTallas.toList()..sort(),
        minPrecioGlobal: _minPrecioGlobal,
        maxPrecioGlobal: _maxPrecioGlobal,
        categoriaId: _filterCategoriaId,
        inversionistaId: _filterInversionistaId,
        precioMin: _filterPrecioMin,
        precioMax: _filterPrecioMax,
        filterTallas: Set.from(_filterTallas),
        conExistencias: _filterConExistencias,
        onApply: ({
          String? categoriaId,
          String? inversionistaId,
          double? precioMin,
          double? precioMax,
          required Set<int> tallas,
          bool? conExistencias,
        }) {
          _filterCategoriaId = categoriaId;
          _filterInversionistaId = inversionistaId;
          _filterPrecioMin = precioMin;
          _filterPrecioMax = precioMax;
          _filterTallas..clear()..addAll(tallas);
          _filterConExistencias = conExistencias;
          if (conExistencias != null) _loadStock();
          _applyFilter();
          setState(() {});
        },
      ),
    );
  }

  Widget _buildActiveFilterChips() {
    final chips = <Widget>[];

    if (_filterCategoriaId != null) {
      final matches = _categorias.where((c) => c.id == _filterCategoriaId);
      final nombre = matches.isEmpty ? '?' : matches.first.nombre;
      chips.add(_FilterChipBadge(
        label: 'Cat: $nombre',
        onRemove: () { _filterCategoriaId = null; _applyFilter(); setState(() {}); },
      ));
    }
    if (_filterInversionistaId != null) {
      String label;
      if (_filterInversionistaId == 'NONE') {
        label = 'Sin inversionista';
      } else {
        final matches = _inversionistas.where((i) => i.id == _filterInversionistaId);
        label = matches.isEmpty ? '?' : matches.first.nombre;
      }
      chips.add(_FilterChipBadge(
        label: 'Inv: $label',
        onRemove: () { _filterInversionistaId = null; _applyFilter(); setState(() {}); },
      ));
    }
    if (_filterPrecioMin != null || _filterPrecioMax != null) {
      final minLabel = _filterPrecioMin?.toStringAsFixed(0) ?? '0';
      final maxLabel = _filterPrecioMax?.toStringAsFixed(0) ?? '∞';
      chips.add(_FilterChipBadge(
        label: '\$$minLabel–\$$maxLabel',
        onRemove: () { _filterPrecioMin = null; _filterPrecioMax = null; _applyFilter(); setState(() {}); },
      ));
    }
    if (_filterTallas.isNotEmpty) {
      final sorted = _filterTallas.toList()..sort();
      chips.add(_FilterChipBadge(
        label: 'T: ${sorted.join(', ')}',
        onRemove: () { _filterTallas.clear(); _applyFilter(); setState(() {}); },
      ));
    }
    if (_filterConExistencias != null) {
      chips.add(_FilterChipBadge(
        label: _filterConExistencias! ? 'Con stock' : 'Sin stock',
        onRemove: () { _filterConExistencias = null; _applyFilter(); setState(() {}); },
      ));
    }

    return Padding(
      padding: const EdgeInsets.fromLTRB(12, 6, 8, 0),
      child: Row(
        children: [
          Expanded(child: Wrap(spacing: 6, runSpacing: 4, children: chips)),
          TextButton(
            onPressed: _clearAllFilters,
            style: TextButton.styleFrom(
              padding: const EdgeInsets.symmetric(horizontal: 6),
              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
              minimumSize: Size.zero,
            ),
            child: const Text('Limpiar', style: TextStyle(fontSize: 12)),
          ),
        ],
      ),
    );
  }

  double _getPrecioForTalla(ZapatoModel zapato, TipoPrecio tipoPrecio, double? talla) {
    final t = talla ?? zapato.medidaInicio.toDouble();
    switch (tipoPrecio) {
      case TipoPrecio.publico: return zapato.getPrecioPublicoForTalla(t);
      case TipoPrecio.mayorista: return zapato.getPrecioCompraForTalla(t) * 1.3;
      case TipoPrecio.inversionista: return zapato.getPrecioCompraForTalla(t) * 1.2;
    }
  }

  void _addToCart(ZapatoModel zapato, CartProvider cartProvider) {
    showDialog(
      context: context,
      builder: (_) => _AddToCartDialog(
        zapato: zapato,
        tipoPrecio: cartProvider.tipoPrecio,
        onAdd: ({required String? colorId, required String? colorNombre, required List<({double talla, int cantidad})> tallasCantidad}) {
          for (final item in tallasCantidad) {
            cartProvider.addItem(
              zapato,
              item.cantidad,
              _getPrecioForTalla(zapato, cartProvider.tipoPrecio, item.talla),
              colorId: colorId,
              colorNombre: colorNombre,
              talla: item.talla,
            );
          }
          final total = tallasCantidad.fold(0, (s, i) => s + i.cantidad);
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text('${zapato.nombre} agregado al carrito ($total ${total == 1 ? 'par' : 'pares'})')),
          );
        },
      ),
    );
  }

  void _goToInventario(ZapatoModel zapato) {
    Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => InventarioScreen(zapato: zapato)),
    );
  }

  void _showForm(BuildContext context, ZapatoModel? zapato) {
    Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => ZapatoFormScreen(zapato: zapato)),
    ).then((_) => _loadZapatos());
  }

  Future<void> _deleteZapato(ZapatoModel zapato) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Confirmar eliminación'),
        content: Text('¿Eliminar "${zapato.nombre}"?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          ElevatedButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Eliminar')),
        ],
      ),
    );
    if (confirm == true && mounted) {
      try {
        await zapatoService.delete(zapato.id);
        if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Zapato eliminado')));
        _loadZapatos();
      } catch (e) {
        if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Error: $e')));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final cartProvider = context.watch<CartProvider>();

    return Scaffold(
      appBar: AppBar(
        title: const Text('Zapatos'),
        actions: [
          Stack(
            alignment: Alignment.center,
            children: [
              IconButton(
                icon: const Icon(Icons.filter_list),
                tooltip: 'Filtros',
                onPressed: _showFilterSheet,
              ),
              if (_hasActiveFilters)
                Positioned(
                  right: 10,
                  top: 10,
                  child: Container(
                    width: 8,
                    height: 8,
                    decoration: const BoxDecoration(
                      color: Colors.orange,
                      shape: BoxShape.circle,
                    ),
                  ),
                ),
            ],
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
            child: Container(
              child: TextField(
                controller: _searchController,
                decoration: InputDecoration(
                  hintText: 'Buscar por nombre, modelo o código...',
                  prefixIcon: const Icon(Icons.search),
                  suffixIcon: _searchQuery.isEmpty
                      ? null
                      : IconButton(
                          icon: const Icon(Icons.close),
                          tooltip: 'Borrar búsqueda',
                          onPressed: () {
                            _searchController.clear();
                            _setSearch('');
                          },
                        ),
                ),
                onChanged: _setSearch,
              ),
            ),
          ),
          if (_hasActiveFilters)
            _buildActiveFilterChips(),
          if (!_loading && _error == null)
            _buildTotalBar(theme),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _error != null
                    ? _buildError()
                    : _filtered.isEmpty
                        ? _buildEmpty(context)
                        : (kIsWeb && MediaQuery.of(context).size.width >= 600)
                            ? _buildWebGrid(context, cartProvider)
                            : _buildMobileList(context, cartProvider),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _showForm(context, null),
        icon: const Icon(Icons.add),
        label: const Text('Nuevo', style: TextStyle(fontWeight: FontWeight.w700)),
      ),
      bottomNavigationBar: (!_loading && _error == null && _filtered.isNotEmpty && _totalPages > 1)
          ? _buildPaginator(theme)
          : null,
    );
  }

  Widget _buildTotalBar(ThemeData theme) {
    final isFiltered = _searchQuery.isNotEmpty || _hasActiveFilters;
    final label = isFiltered
        ? '${_filtered.length} resultado${_filtered.length == 1 ? '' : 's'} de ${_zapatos.length} artículos'
        : '${_zapatos.length} artículo${_zapatos.length == 1 ? '' : 's'} en total';
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
      child: Row(
        children: [
          Icon(Icons.inventory_2_outlined, size: 16, color: theme.hintColor),
          const SizedBox(width: 6),
          Text(label, style: theme.textTheme.bodySmall?.copyWith(color: theme.hintColor)),
        ],
      ),
    );
  }

  Widget _buildPaginator(ThemeData theme) {
    return NeoPaginator(page: _page, totalPages: _totalPages, onPageChanged: _goToPage);
  }

  Widget _buildError() {
    return Center(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          const Icon(Icons.wifi_off, size: 64, color: Colors.red),
          const SizedBox(height: 16),
          const Text('Error al conectar con el servidor'),
          const SizedBox(height: 8),
          Text(_error!, style: const TextStyle(fontSize: 12, color: Colors.grey)),
          const SizedBox(height: 16),
          ElevatedButton.icon(
            onPressed: _loadZapatos,
            icon: const Icon(Icons.refresh),
            label: const Text('Reintentar'),
          ),
        ],
      ),
    );
  }

  Widget _buildEmpty(BuildContext context) {
    final theme = Theme.of(context);
    return Center(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(Icons.inventory_2, size: 64, color: theme.disabledColor),
          const SizedBox(height: 16),
          Text('No hay zapatos registrados', style: theme.textTheme.bodyLarge),
          const SizedBox(height: 16),
          ElevatedButton.icon(
            onPressed: () => _showForm(context, null),
            icon: const Icon(Icons.add),
            label: const Text('Registrar primer zapato'),
          ),
        ],
      ),
    );
  }

  Widget _buildMobileList(BuildContext context, CartProvider cartProvider) {
    return RefreshIndicator(
      onRefresh: _handleRefresh,
      child: ListView.builder(
        padding: const EdgeInsets.symmetric(horizontal: 16),
        itemCount: _paginated.length,
        itemBuilder: (context, index) {
          final zapato = _paginated[index];
          return _ZapatoCard(
            zapato: zapato,
            tipoPrecio: cartProvider.tipoPrecio,
            onEdit: () => _showForm(context, zapato),
            onAddToCart: () => _addToCart(zapato, cartProvider),
            onDelete: () => _deleteZapato(zapato),
            onInventario: () => _goToInventario(zapato),
          );
        },
      ),
    );
  }

  Widget _buildWebGrid(BuildContext context, CartProvider cartProvider) {
    final items = _paginated;
    return LayoutBuilder(
      builder: (context, constraints) {
        final columns = (constraints.maxWidth / 260).floor().clamp(2, 6);
        // La foto es cuadrada (mide lo mismo que el ancho de la celda) y debajo van los datos.
        final anchoCelda = (constraints.maxWidth - 32 - 16 * (columns - 1)) / columns;
        return GridView.builder(
          controller: _scrollController,
          padding: const EdgeInsets.all(16),
          gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: columns,
            mainAxisExtent: anchoCelda + 300,
            crossAxisSpacing: 16,
            mainAxisSpacing: 16,
          ),
          itemCount: items.length,
          itemBuilder: (context, index) {
            final zapato = items[index];
            return _ZapatoGridCard(
              zapato: zapato,
              tipoPrecio: cartProvider.tipoPrecio,
              onEdit: () => _showForm(context, zapato),
              onAddToCart: () => _addToCart(zapato, cartProvider),
              onDelete: () => _deleteZapato(zapato),
              onInventario: () => _goToInventario(zapato),
            );
          },
        );
      },
    );
  }
}

// ── Tarjeta de calzado ───────────────────────────────────────────────────────────
//
// Jerarquía (de lo más a lo menos importante para el vendedor en el mostrador):
//   1. Nombre y precio (qué es y cuánto cuesta). Con precio por talla, una mini tabla
//      "Talla → Precio" para no tener que abrir el formulario de edición.
//   2. Colores disponibles.
//   3. Acción principal: Agregar. Junto a ella, Inventario.
//   4. Acciones poco frecuentes (Editar, Eliminar) en el menú "⋮".

enum _AccionZapato { etiqueta, editar, eliminar }

/// Menú "⋮" con Editar y Eliminar. Agregar al carrito e Inventario siempre están a la vista.
class _MenuZapato extends StatelessWidget {
  final ZapatoModel zapato;
  final VoidCallback onEdit;
  final VoidCallback onDelete;

  const _MenuZapato({required this.zapato, required this.onEdit, required this.onDelete});

  @override
  Widget build(BuildContext context) {
    final t = NeoTheme.of(context);
    return SizedBox(
      width: 40,
      height: 40,
      child: PopupMenuButton<_AccionZapato>(
        tooltip: 'Más acciones',
        padding: EdgeInsets.zero,
        icon: Icon(Icons.more_vert, color: t.muted),
        color: t.paper,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(8),
          side: BorderSide(color: t.border),
        ),
        onSelected: (accion) {
          switch (accion) {
            case _AccionZapato.etiqueta:
              showEtiquetaSheet(context, zapato);
              break;
            case _AccionZapato.editar:
              onEdit();
              break;
            case _AccionZapato.eliminar:
              onDelete();
              break;
          }
        },
        itemBuilder: (_) => [
          const PopupMenuItem(
            value: _AccionZapato.etiqueta,
            child: Row(children: [Icon(Icons.label_outline, size: 20), SizedBox(width: 12), Text('Etiqueta')]),
          ),
          const PopupMenuItem(
            value: _AccionZapato.editar,
            child: Row(children: [Icon(Icons.edit_outlined, size: 20), SizedBox(width: 12), Text('Editar')]),
          ),
          PopupMenuItem(
            value: _AccionZapato.eliminar,
            child: Row(children: [
              Icon(Icons.delete_outline, size: 20, color: Colors.red.shade700),
              const SizedBox(width: 12),
              Text('Eliminar', style: TextStyle(color: Colors.red.shade700)),
            ]),
          ),
        ],
      ),
    );
  }
}

/// Nombre y modelo · categoría, con el menú de acciones a la derecha.
class _TituloZapato extends StatelessWidget {
  final ZapatoModel zapato;
  final VoidCallback onEdit;
  final VoidCallback onDelete;

  const _TituloZapato({required this.zapato, required this.onEdit, required this.onDelete});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final detalle = [
      zapato.modelo,
      if (zapato.categoria != null) zapato.categoria!.nombre,
    ].join('  ·  ');

    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: Padding(
            padding: const EdgeInsets.only(top: 2),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  zapato.nombre,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700, height: 1.2),
                ),
                const SizedBox(height: 2),
                Wrap(
                  spacing: 6,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Text(
                      detalle,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.bodySmall?.copyWith(color: theme.hintColor),
                    ),
                    if (zapato.horma != Horma.normal) _HormaBadge(horma: zapato.horma),
                  ],
                ),
              ],
            ),
          ),
        ),
        _MenuZapato(zapato: zapato, onEdit: onEdit, onDelete: onDelete),
      ],
    );
  }
}

/// Precio del zapato. Un solo precio: el monto grande y debajo sus tallas. Precio por talla:
/// mini tabla "Talla → Precio" para verlo sin abrir el formulario de edición.
class _PrecioZapato extends StatelessWidget {
  final ZapatoModel zapato;
  final TipoPrecio tipoPrecio;
  final int maxFilas;

  const _PrecioZapato({required this.zapato, required this.tipoPrecio, this.maxFilas = 4});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final tarifas = tarifasPorTalla(zapato, tipoPrecio);

    if (tarifas.length == 1) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            formatPesoCorto(tarifas.first.precio),
            style: theme.textTheme.titleLarge?.copyWith(
              color: NeoTheme.of(context).accent,
              fontWeight: FontWeight.w700,
              height: 1.1,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            'Tallas ${tarifas.first.tallas}',
            style: theme.textTheme.bodySmall?.copyWith(color: theme.hintColor, fontWeight: FontWeight.w600),
          ),
        ],
      );
    }
    return _TablaPrecios(tarifas: tarifas, maxFilas: maxFilas);
  }
}

class _TablaPrecios extends StatelessWidget {
  final List<TarifaTalla> tarifas;
  final int maxFilas;

  const _TablaPrecios({required this.tarifas, required this.maxFilas});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final t = NeoTheme.of(context);
    final visibles = tarifas.take(maxFilas).toList();
    final ocultas = tarifas.length - visibles.length;
    final encabezado = theme.textTheme.labelSmall?.copyWith(color: theme.hintColor, fontWeight: FontWeight.w600);

    return Container(
      padding: const EdgeInsets.fromLTRB(10, 6, 10, 6),
      decoration: BoxDecoration(
        color: t.accentSoft,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(children: [Text('Talla', style: encabezado), const Spacer(), Text('Precio', style: encabezado)]),
          const SizedBox(height: 2),
          for (final tarifa in visibles)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 2),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      tarifa.tallas,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w700),
                    ),
                  ),
                  Text(
                    formatPesoCorto(tarifa.precio),
                    style: theme.textTheme.bodyMedium?.copyWith(
                      fontWeight: FontWeight.w700,
                      color: t.accent,
                      fontFeatures: const [FontFeature.tabularFigures()],
                    ),
                  ),
                ],
              ),
            ),
          if (ocultas > 0)
            Text('+$ocultas más', style: encabezado),
        ],
      ),
    );
  }
}

/// Puntos de color (hasta [max]) y "+N" si hay más.
class _ColoresZapato extends StatelessWidget {
  final List<ZapatoColorModel> colores;
  final double size;
  final int max;

  const _ColoresZapato({required this.colores, this.size = 20, this.max = 6});

  @override
  Widget build(BuildContext context) {
    if (colores.isEmpty) return const SizedBox.shrink();
    final theme = Theme.of(context);
    final visibles = colores.take(max).toList();
    final ocultos = colores.length - visibles.length;
    return Wrap(
      spacing: 6,
      runSpacing: 6,
      crossAxisAlignment: WrapCrossAlignment.center,
      children: [
        for (final zc in visibles) ColorCircle(color: zc.color, size: size),
        if (ocultos > 0)
          Text('+$ocultos', style: theme.textTheme.bodySmall?.copyWith(fontWeight: FontWeight.w700)),
      ],
    );
  }
}

/// Acción principal (Agregar) a todo lo ancho, con Inventario al lado.
class _AccionesZapato extends StatelessWidget {
  final double alto;
  final VoidCallback onAddToCart;
  final VoidCallback onInventario;

  const _AccionesZapato({required this.alto, required this.onAddToCart, required this.onInventario});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: SizedBox(
            height: alto,
            child: ElevatedButton.icon(
              onPressed: onAddToCart,
              icon: const Icon(Icons.add_shopping_cart, size: 20),
              label: const Text('Agregar'),
              style: ElevatedButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 12)),
            ),
          ),
        ),
        const SizedBox(width: 8),
        NeoIconButton(icon: Icons.inventory_2_outlined, tooltip: 'Inventario', size: alto, onTap: onInventario),
      ],
    );
  }
}

/// Tarjeta de la lista (celular): foto a la izquierda, datos a la derecha, acciones abajo.
class _ZapatoCard extends StatelessWidget {
  final ZapatoModel zapato;
  final TipoPrecio tipoPrecio;
  final VoidCallback onEdit;
  final VoidCallback onAddToCart;
  final VoidCallback onDelete;
  final VoidCallback onInventario;

  const _ZapatoCard({
    required this.zapato,
    required this.tipoPrecio,
    required this.onEdit,
    required this.onAddToCart,
    required this.onDelete,
    required this.onInventario,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 20, right: 4),
      decoration: neoCardDecoration(context),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 116,
                  height: 116,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: NeoTheme.of(context).border),
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: _ZapatoCarousel(fotos: _getEffectiveFotos(zapato), borderRadius: BorderRadius.zero),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      _TituloZapato(zapato: zapato, onEdit: onEdit, onDelete: onDelete),
                      const SizedBox(height: 6),
                      _PrecioZapato(zapato: zapato, tipoPrecio: tipoPrecio, maxFilas: 4),
                    ],
                  ),
                ),
              ],
            ),
            if (zapato.colores.isNotEmpty) ...[
              const SizedBox(height: 12),
              _ColoresZapato(colores: zapato.colores, size: 22, max: 8),
            ],
            const SizedBox(height: 12),
            _AccionesZapato(alto: 48, onAddToCart: onAddToCart, onInventario: onInventario),
          ],
        ),
      ),
    );
  }
}

/// Tarjeta de la cuadrícula (web): foto arriba, datos en medio y acciones ancladas abajo.
class _ZapatoGridCard extends StatelessWidget {
  final ZapatoModel zapato;
  final TipoPrecio tipoPrecio;
  final VoidCallback onEdit;
  final VoidCallback onAddToCart;
  final VoidCallback onDelete;
  final VoidCallback onInventario;

  const _ZapatoGridCard({
    required this.zapato,
    required this.tipoPrecio,
    required this.onEdit,
    required this.onAddToCart,
    required this.onDelete,
    required this.onInventario,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: neoCardDecoration(context),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Foto cuadrada: las imágenes de catálogo son 1:1 y así se ven completas. Al ser todas del
          // mismo tamaño, fotos y botones quedan alineados en cada fila.
          AspectRatio(
            aspectRatio: 1,
            child: _ZapatoCarousel(fotos: _getEffectiveFotos(zapato), borderRadius: BorderRadius.zero),
          ),
          Container(height: 1, color: NeoTheme.of(context).border),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 8, 8, 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  _TituloZapato(zapato: zapato, onEdit: onEdit, onDelete: onDelete),
                  const SizedBox(height: 8),
                  Padding(
                    padding: const EdgeInsets.only(right: 4),
                    child: _PrecioZapato(zapato: zapato, tipoPrecio: tipoPrecio, maxFilas: 3),
                  ),
                  if (zapato.colores.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    _ColoresZapato(colores: zapato.colores, size: 18, max: 6),
                  ],
                  const Spacer(),
                  Padding(
                    padding: const EdgeInsets.only(right: 4),
                    child: _AccionesZapato(alto: 44, onAddToCart: onAddToCart, onInventario: onInventario),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

List<String> _getEffectiveFotos(ZapatoModel z) {
  if (z.fotos.isNotEmpty) return z.fotos;
  if (z.foto != null && z.foto!.isNotEmpty) return [z.foto!];
  return [];
}

class _ZapatoCarousel extends StatefulWidget {
  final List<String> fotos;
  final BorderRadius borderRadius;

  const _ZapatoCarousel({
    required this.fotos,
    this.borderRadius = const BorderRadius.all(Radius.circular(8)),
  });

  @override
  State<_ZapatoCarousel> createState() => _ZapatoCarouselState();
}

class _ZapatoCarouselState extends State<_ZapatoCarousel> {
  late PageController _pageController;
  int _currentIndex = 0;

  @override
  void initState() {
    super.initState();
    _pageController = PageController();
  }

  @override
  void dispose() {
    _pageController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final fotos = widget.fotos;

    if (fotos.isEmpty) {
      return ClipRRect(
        borderRadius: widget.borderRadius,
        child: Container(
          color: Colors.grey[200],
          child: Center(child: Icon(Icons.inventory_2, color: Colors.grey[400])),
        ),
      );
    }

    if (fotos.length == 1) {
      return GestureDetector(
        onTap: () => showPhotoLightbox(context, fotos, 0),
        child: ClipRRect(
          borderRadius: widget.borderRadius,
          child: ZapatoImage(imageUrl: fotos[0], height: double.infinity, width: double.infinity, borderRadius: 0),
        ),
      );
    }

    return ClipRRect(
      borderRadius: widget.borderRadius,
      child: Stack(
        children: [
          PageView.builder(
            controller: _pageController,
            itemCount: fotos.length,
            onPageChanged: (i) => setState(() => _currentIndex = i),
            itemBuilder: (_, i) => GestureDetector(
              onTap: () => showPhotoLightbox(context, fotos, _currentIndex),
              child: ZapatoImage(imageUrl: fotos[i], height: double.infinity, width: double.infinity, borderRadius: 0),
            ),
          ),
          Positioned(
            bottom: 4,
            left: 0,
            right: 0,
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: List.generate(fotos.length, (i) => AnimatedContainer(
                duration: const Duration(milliseconds: 200),
                margin: const EdgeInsets.symmetric(horizontal: 2),
                width: _currentIndex == i ? 12 : 5,
                height: 5,
                decoration: BoxDecoration(
                  color: _currentIndex == i ? Colors.white : Colors.white54,
                  borderRadius: BorderRadius.circular(3),
                  boxShadow: const [BoxShadow(color: Colors.black26, blurRadius: 2)],
                ),
              )),
            ),
          ),
        ],
      ),
    );
  }
}

String _tallaDialogLabel(double t) =>
    t % 1 == 0 ? t.toInt().toString() : t.toString();

class _HormaBadge extends StatelessWidget {
  final Horma horma;
  const _HormaBadge({required this.horma});

  @override
  Widget build(BuildContext context) {
    final isAmplio = horma == Horma.amplio;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
      decoration: BoxDecoration(
        color: isAmplio ? Colors.blue.shade100 : Colors.orange.shade100,
        borderRadius: BorderRadius.circular(10),
      ),
      child: Text(
        horma.label,
        style: Theme.of(context).textTheme.labelSmall?.copyWith(
          color: isAmplio ? Colors.blue.shade800 : Colors.orange.shade800,
          fontWeight: FontWeight.bold,
        ),
      ),
    );
  }
}

// ── Add-to-cart dialog with color + talla selection ───────────────────────────

class _AddToCartDialog extends StatefulWidget {
  final ZapatoModel zapato;
  final TipoPrecio tipoPrecio;
  final void Function({
    required String? colorId,
    required String? colorNombre,
    required List<({double talla, int cantidad})> tallasCantidad,
  }) onAdd;

  const _AddToCartDialog({
    required this.zapato,
    required this.tipoPrecio,
    required this.onAdd,
  });

  @override
  State<_AddToCartDialog> createState() => _AddToCartDialogState();
}

class _AddToCartDialogState extends State<_AddToCartDialog> {
  String? _selectedColorId;
  final Map<double, int> _selectedTallas = {};
  List<InventarioItemModel> _inventario = [];
  bool _loadingInv = true;

  List<double> get _tallas => tallasDelZapato(widget.zapato.medidaInicio, widget.zapato.medidaFin);

  @override
  void initState() {
    super.initState();
    if (widget.zapato.colores.isNotEmpty) {
      _selectedColorId = widget.zapato.colores.first.colorId;
    }
    _loadInventario();
  }

  Future<void> _loadInventario() async {
    try {
      final items = await inventarioService.getByZapato(widget.zapato.id);
      if (mounted) setState(() { _inventario = items; _loadingInv = false; });
    } catch (_) {
      if (mounted) setState(() => _loadingInv = false);
    }
  }

  int _stock(String? colorId, double? talla) {
    if (colorId == null || talla == null) return 0;
    try {
      return _inventario
          .firstWhere((i) => i.colorId == colorId && i.talla == talla)
          .cantidad;
    } catch (_) {
      return 0;
    }
  }

  int get _totalItems => _selectedTallas.values.fold(0, (s, q) => s + q);

  double _priceForTalla(double t) {
    switch (widget.tipoPrecio) {
      case TipoPrecio.publico: return widget.zapato.getPrecioPublicoForTalla(t);
      case TipoPrecio.mayorista: return widget.zapato.getPrecioCompraForTalla(t) * 1.3;
      case TipoPrecio.inversionista: return widget.zapato.getPrecioCompraForTalla(t) * 1.2;
    }
  }

  double get _totalPrice {
    double total = 0;
    _selectedTallas.forEach((talla, qty) => total += _priceForTalla(talla) * qty);
    return total;
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colores = widget.zapato.colores;
    final tallas = _tallas;
    final colorNombre = colores.isEmpty
        ? null
        : colores.firstWhere((c) => c.colorId == _selectedColorId,
              orElse: () => colores.first)
            .color
            .nombre;
    final horma = widget.zapato.horma;

    return AlertDialog(
      title: Row(
        children: [
          Expanded(child: Text(widget.zapato.nombre, style: theme.textTheme.titleMedium)),
          if (horma != Horma.normal)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
              decoration: BoxDecoration(
                color: horma == Horma.amplio
                    ? Colors.blue.shade100
                    : Colors.orange.shade100,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Text(
                horma.label,
                style: theme.textTheme.labelSmall?.copyWith(
                  color: horma == Horma.amplio
                      ? Colors.blue.shade800
                      : Colors.orange.shade800,
                  fontWeight: FontWeight.bold,
                ),
              ),
            ),
        ],
      ),
      content: SizedBox(
        width: 320,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Precio resumen arriba
            Text(
              _totalItems > 0
                  ? '\$${formatPrice(_totalPrice)} · $_totalItems ${_totalItems == 1 ? 'par' : 'pares'}'
                  : 'Sin selección',
              style: theme.textTheme.titleMedium?.copyWith(
                color: _totalItems > 0 ? Colors.green.shade700 : theme.hintColor,
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: 12),
            // Color selection
            if (colores.isNotEmpty) ...[
              Text('Color', style: theme.textTheme.labelLarge),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: colores.map((zc) {
                  final selected = _selectedColorId == zc.colorId;
                  return GestureDetector(
                    onTap: () => setState(() {
                      _selectedColorId = zc.colorId;
                      _selectedTallas.clear();
                    }),
                    child: AnimatedContainer(
                      duration: const Duration(milliseconds: 150),
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                      decoration: BoxDecoration(
                        border: Border.all(
                          color: selected ? theme.colorScheme.primary : theme.dividerColor,
                          width: selected ? 2 : 1,
                        ),
                        borderRadius: BorderRadius.circular(20),
                        color: selected ? theme.colorScheme.primaryContainer : null,
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          ColorCircle(color: zc.color, size: 16),
                          const SizedBox(width: 6),
                          Text(zc.color.nombre, style: theme.textTheme.bodySmall),
                        ],
                      ),
                    ),
                  );
                }).toList(),
              ),
              const SizedBox(height: 16),
            ],
            // Talla selection (multi-select: toca para añadir cantidad, badge muestra el total)
            if (tallas.isNotEmpty) ...[
              Text('Tallas  •  toca para seleccionar', style: theme.textTheme.labelLarge),
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                runSpacing: 18,
                children: tallas.map((t) {
                  final count = _selectedTallas[t] ?? 0;
                  final stock = _loadingInv ? -1 : _stock(_selectedColorId, t);
                  final sinStock = !_loadingInv && stock == 0;
                  final selected = count > 0;
                  return Stack(
                    clipBehavior: Clip.none,
                    children: [
                      GestureDetector(
                        onTap: sinStock ? null : () {
                          setState(() {
                            final current = _selectedTallas[t] ?? 0;
                            final maxCount = (!_loadingInv && stock > 0) ? stock : 10;
                            if (current < maxCount) {
                              _selectedTallas[t] = current + 1;
                            } else {
                              _selectedTallas.remove(t);
                            }
                          });
                        },
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 150),
                          width: 58,
                          padding: const EdgeInsets.symmetric(vertical: 6),
                          decoration: BoxDecoration(
                            border: Border.all(
                              color: selected
                                  ? theme.colorScheme.primary
                                  : sinStock
                                      ? theme.disabledColor.withOpacity(0.3)
                                      : theme.dividerColor,
                              width: selected ? 2 : 1,
                            ),
                            borderRadius: BorderRadius.circular(8),
                            color: selected
                                ? theme.colorScheme.primaryContainer
                                : sinStock
                                    ? theme.disabledColor.withOpacity(0.05)
                                    : null,
                          ),
                          child: Column(
                            children: [
                              Text(
                                'MX ${_tallaDialogLabel(t)}',
                                textAlign: TextAlign.center,
                                style: theme.textTheme.labelMedium?.copyWith(
                                  fontWeight: FontWeight.bold,
                                  color: sinStock ? theme.disabledColor : theme.colorScheme.primary,
                                ),
                              ),
                              Text(
                                'EU ${_tallaDialogLabel(mxToEu(t))}',
                                textAlign: TextAlign.center,
                                style: theme.textTheme.labelSmall?.copyWith(
                                  color: sinStock ? theme.disabledColor : theme.hintColor,
                                ),
                              ),
                              Text(
                                'US ${_tallaDialogLabel(mxToUs(t))}',
                                textAlign: TextAlign.center,
                                style: theme.textTheme.labelSmall?.copyWith(
                                  color: sinStock ? theme.disabledColor : theme.hintColor,
                                ),
                              ),
                              if (!_loadingInv)
                                Container(
                                  margin: const EdgeInsets.only(top: 2),
                                  padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 1),
                                  decoration: BoxDecoration(
                                    color: stock > 0 ? Colors.green.shade100 : Colors.transparent,
                                    borderRadius: BorderRadius.circular(4),
                                  ),
                                  child: Text(
                                    stock > 0 ? '$stock' : '–',
                                    textAlign: TextAlign.center,
                                    style: theme.textTheme.labelSmall?.copyWith(
                                      color: stock > 0 ? Colors.green.shade800 : theme.disabledColor,
                                      fontWeight: FontWeight.bold,
                                    ),
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ),
                      // Badge con la cantidad seleccionada; tócalo para quitar la talla
                      if (count > 0)
                        Positioned(
                          top: -8,
                          left: -8,
                          child: GestureDetector(
                            onTap: () => setState(() => _selectedTallas.remove(t)),
                            child: Container(
                              width: 20,
                              height: 20,
                              decoration: BoxDecoration(
                                color: theme.colorScheme.primary,
                                shape: BoxShape.circle,
                                border: Border.all(color: theme.colorScheme.surface, width: 1.5),
                              ),
                              child: Center(
                                child: Text(
                                  '$count',
                                  style: TextStyle(
                                    color: theme.colorScheme.onPrimary,
                                    fontSize: 11,
                                    fontWeight: FontWeight.bold,
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ),
                    ],
                  );
                }).toList(),
              ),
              const SizedBox(height: 12),
            ],
            // Resumen de selección
            if (_selectedTallas.isNotEmpty)
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                decoration: BoxDecoration(
                  color: theme.colorScheme.primaryContainer.withOpacity(0.5),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Row(
                  children: [
                    Icon(Icons.check_circle_outline, size: 16, color: theme.colorScheme.primary),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        _selectedTallas.entries
                            .map((e) => 'T${_tallaDialogLabel(e.key)}${e.value > 1 ? ' ×${e.value}' : ''}')
                            .join(', '),
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.primary,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Cancelar'),
        ),
        FilledButton(
          onPressed: _totalItems == 0
              ? null
              : () {
                  Navigator.pop(context);
                  widget.onAdd(
                    colorId: _selectedColorId,
                    colorNombre: colorNombre,
                    tallasCantidad: _selectedTallas.entries
                        .map((e) => (talla: e.key, cantidad: e.value))
                        .toList(),
                  );
                },
          child: const Text('Agregar'),
        ),
      ],
    );
  }
}

// ── Filter chip badge ─────────────────────────────────────────────────────────

class _FilterChipBadge extends StatelessWidget {
  final String label;
  final VoidCallback onRemove;
  const _FilterChipBadge({required this.label, required this.onRemove});

  @override
  Widget build(BuildContext context) {
    return Chip(
      label: Text(label, style: const TextStyle(fontSize: 12)),
      deleteIcon: const Icon(Icons.close, size: 14),
      onDeleted: onRemove,
      materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
      padding: const EdgeInsets.symmetric(horizontal: 4),
      visualDensity: VisualDensity.compact,
    );
  }
}

// ── Filter bottom sheet ───────────────────────────────────────────────────────

class _FilterSheet extends StatefulWidget {
  final List<CategoriaModel> categorias;
  final List<InversionistaModel> inversionistas;
  final List<int> allTallas;
  final double minPrecioGlobal;
  final double maxPrecioGlobal;
  final String? categoriaId;
  final String? inversionistaId;
  final double? precioMin;
  final double? precioMax;
  final Set<int> filterTallas;
  final bool? conExistencias;
  final void Function({
    String? categoriaId,
    String? inversionistaId,
    double? precioMin,
    double? precioMax,
    required Set<int> tallas,
    bool? conExistencias,
  }) onApply;

  const _FilterSheet({
    required this.categorias,
    required this.inversionistas,
    required this.allTallas,
    required this.minPrecioGlobal,
    required this.maxPrecioGlobal,
    required this.categoriaId,
    required this.inversionistaId,
    required this.precioMin,
    required this.precioMax,
    required this.filterTallas,
    required this.conExistencias,
    required this.onApply,
  });

  @override
  State<_FilterSheet> createState() => _FilterSheetState();
}

class _FilterSheetState extends State<_FilterSheet> {
  String? _categoriaId;
  String? _inversionistaId;
  bool _usePrecioFilter = false;
  late RangeValues _precioRange;
  late Set<int> _tallas;
  bool? _conExistencias;

  @override
  void initState() {
    super.initState();
    _categoriaId = widget.categoriaId;
    _inversionistaId = widget.inversionistaId;
    _usePrecioFilter = widget.precioMin != null || widget.precioMax != null;
    _precioRange = RangeValues(
      widget.precioMin ?? widget.minPrecioGlobal,
      widget.precioMax ?? widget.maxPrecioGlobal,
    );
    _tallas = Set.from(widget.filterTallas);
    _conExistencias = widget.conExistencias;
  }

  void _clearAll() {
    setState(() {
      _categoriaId = null;
      _inversionistaId = null;
      _usePrecioFilter = false;
      _precioRange = RangeValues(widget.minPrecioGlobal, widget.maxPrecioGlobal);
      _tallas.clear();
      _conExistencias = null;
    });
  }

  void _apply() {
    widget.onApply(
      categoriaId: _categoriaId,
      inversionistaId: _inversionistaId,
      precioMin: _usePrecioFilter ? _precioRange.start : null,
      precioMax: _usePrecioFilter ? _precioRange.end : null,
      tallas: _tallas,
      conExistencias: _conExistencias,
    );
    Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final samePrice = widget.minPrecioGlobal >= widget.maxPrecioGlobal;
    final priceDivisions = samePrice
        ? 1
        : ((widget.maxPrecioGlobal - widget.minPrecioGlobal) / 50).round().clamp(1, 100);

    return DraggableScrollableSheet(
      initialChildSize: 0.75,
      minChildSize: 0.4,
      maxChildSize: 0.95,
      expand: false,
      builder: (_, scrollController) => Column(
        children: [
          // Handle bar
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 12),
            child: Container(
              width: 40,
              height: 4,
              decoration: BoxDecoration(
                color: theme.dividerColor,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
            child: Row(
              children: [
                Text('Filtros',
                    style: theme.textTheme.titleLarge
                        ?.copyWith(fontWeight: FontWeight.bold)),
                const Spacer(),
                TextButton(
                  onPressed: _clearAll,
                  child: const Text('Limpiar todo'),
                ),
              ],
            ),
          ),
          const Divider(height: 1),
          Expanded(
            child: ListView(
              controller: scrollController,
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
              children: [
                // ── Categoría ──────────────────────────────────────
                if (widget.categorias.isNotEmpty) ...[
                  const SizedBox(height: 20),
                  Text('Categoría',
                      style: theme.textTheme.titleSmall
                          ?.copyWith(fontWeight: FontWeight.w600)),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    children: [
                      FilterChip(
                        label: const Text('Todas'),
                        selected: _categoriaId == null,
                        onSelected: (_) => setState(() => _categoriaId = null),
                      ),
                      ...widget.categorias.map((c) => FilterChip(
                            label: Text(c.nombre),
                            selected: _categoriaId == c.id,
                            onSelected: (_) => setState(() =>
                                _categoriaId =
                                    _categoriaId == c.id ? null : c.id),
                          )),
                    ],
                  ),
                ],

                // ── Inversionista ────────────────────────────────────
                if (widget.inversionistas.isNotEmpty) ...[
                  const SizedBox(height: 20),
                  const Divider(height: 1),
                  const SizedBox(height: 20),
                  Text('Inversionista',
                      style: theme.textTheme.titleSmall
                          ?.copyWith(fontWeight: FontWeight.w600)),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    children: [
                      FilterChip(
                        label: const Text('Todos'),
                        selected: _inversionistaId == null,
                        onSelected: (_) =>
                            setState(() => _inversionistaId = null),
                      ),
                      FilterChip(
                        label: const Text('Sin inversionista'),
                        selected: _inversionistaId == 'NONE',
                        onSelected: (_) => setState(() => _inversionistaId =
                            _inversionistaId == 'NONE' ? null : 'NONE'),
                      ),
                      ...widget.inversionistas.map((inv) => FilterChip(
                            label: Text(inv.nombre),
                            selected: _inversionistaId == inv.id,
                            onSelected: (_) => setState(() =>
                                _inversionistaId = _inversionistaId == inv.id
                                    ? null
                                    : inv.id),
                          )),
                    ],
                  ),
                ],

                // ── Precio ────────────────────────────────────────────
                if (!samePrice) ...[
                  const SizedBox(height: 20),
                  const Divider(height: 1),
                  const SizedBox(height: 20),
                  Row(
                    children: [
                      Text('Precio (público)',
                          style: theme.textTheme.titleSmall
                              ?.copyWith(fontWeight: FontWeight.w600)),
                      const Spacer(),
                      Switch(
                        value: _usePrecioFilter,
                        onChanged: (v) => setState(() => _usePrecioFilter = v),
                      ),
                    ],
                  ),
                  if (_usePrecioFilter) ...[
                    const SizedBox(height: 4),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text('\$${_precioRange.start.toStringAsFixed(0)}',
                            style: theme.textTheme.bodySmall),
                        Text('\$${_precioRange.end.toStringAsFixed(0)}',
                            style: theme.textTheme.bodySmall),
                      ],
                    ),
                    RangeSlider(
                      values: _precioRange,
                      min: widget.minPrecioGlobal,
                      max: widget.maxPrecioGlobal,
                      divisions: priceDivisions,
                      labels: RangeLabels(
                        '\$${_precioRange.start.toStringAsFixed(0)}',
                        '\$${_precioRange.end.toStringAsFixed(0)}',
                      ),
                      onChanged: (v) => setState(() => _precioRange = v),
                    ),
                  ],
                ],

                // ── Tallas ────────────────────────────────────────────
                if (widget.allTallas.isNotEmpty) ...[
                  const SizedBox(height: 20),
                  const Divider(height: 1),
                  const SizedBox(height: 20),
                  Text('Tallas (MX)',
                      style: theme.textTheme.titleSmall
                          ?.copyWith(fontWeight: FontWeight.w600)),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    children: widget.allTallas
                        .map((t) => FilterChip(
                              label: Text('$t'),
                              selected: _tallas.contains(t),
                              onSelected: (_) => setState(() {
                                if (_tallas.contains(t)) {
                                  _tallas.remove(t);
                                } else {
                                  _tallas.add(t);
                                }
                              }),
                            ))
                        .toList(),
                  ),
                ],

                // ── Existencias ───────────────────────────────────────
                const SizedBox(height: 20),
                const Divider(height: 1),
                const SizedBox(height: 20),
                Text('Existencias',
                    style: theme.textTheme.titleSmall
                        ?.copyWith(fontWeight: FontWeight.w600)),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  children: [
                    FilterChip(
                      label: const Text('Todos'),
                      selected: _conExistencias == null,
                      onSelected: (_) =>
                          setState(() => _conExistencias = null),
                    ),
                    FilterChip(
                      label: const Text('Con stock'),
                      selected: _conExistencias == true,
                      onSelected: (_) => setState(() => _conExistencias =
                          _conExistencias == true ? null : true),
                    ),
                    FilterChip(
                      label: const Text('Sin stock'),
                      selected: _conExistencias == false,
                      onSelected: (_) => setState(() => _conExistencias =
                          _conExistencias == false ? null : false),
                    ),
                  ],
                ),
                const SizedBox(height: 80),
              ],
            ),
          ),
          // ── Botones ────────────────────────────────────────────────
          Container(
            padding: EdgeInsets.fromLTRB(
                16, 12, 16, MediaQuery.of(context).padding.bottom + 12),
            decoration: BoxDecoration(
              color: theme.colorScheme.surface,
              border: Border(top: BorderSide(color: theme.dividerColor)),
            ),
            child: Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: () => Navigator.pop(context),
                    child: const Text('Cancelar'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  flex: 2,
                  child: FilledButton(
                    onPressed: _apply,
                    child: const Text('Aplicar filtros'),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
