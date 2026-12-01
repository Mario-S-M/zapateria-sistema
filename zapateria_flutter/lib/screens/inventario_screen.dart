import 'package:flutter/material.dart';
import 'package:zapateria_flutter/components/neo_style.dart';
import 'package:zapateria_flutter/models/models.dart';
import 'package:zapateria_flutter/services/inventario_service.dart';
import 'package:zapateria_flutter/components/color_circle.dart';
import 'package:zapateria_flutter/screens/scan_inventario_screen.dart';
import 'package:zapateria_flutter/utils/talla_converter.dart';
import 'package:zapateria_flutter/utils/tallas_zapato.dart';

class InventarioScreen extends StatefulWidget {
  final ZapatoModel zapato;

  const InventarioScreen({super.key, required this.zapato});

  @override
  State<InventarioScreen> createState() => _InventarioScreenState();
}

class _InventarioScreenState extends State<InventarioScreen> {
  // controllers[colorId][talla] = TextEditingController
  final Map<String, Map<double, TextEditingController>> _controllers = {};
  bool _loading = true;
  bool _saving = false;

  List<ZapatoColorModel> get _colores => widget.zapato.colores;

  // Tallas enteras y medias: 23, 23.5, 24, 24.5, ... hasta la talla final con su media.
  List<double> get _tallas =>
      tallasDelZapato(widget.zapato.medidaInicio, widget.zapato.medidaFin);

  @override
  void initState() {
    super.initState();
    _initControllers();
    _loadInventario();
  }

  void _initControllers() {
    final tallas = _tallas;
    for (final zc in _colores) {
      _controllers[zc.colorId] = {};
      for (final t in tallas) {
        _controllers[zc.colorId]![t] = TextEditingController(text: '0');
      }
    }
    if (_colores.isEmpty) {
      _controllers['__none__'] = {};
      for (final t in tallas) {
        _controllers['__none__']![t] = TextEditingController(text: '0');
      }
    }
  }

  Future<void> _loadInventario() async {
    try {
      final items = await inventarioService.getByZapato(widget.zapato.id);
      for (final item in items) {
        final key = item.colorId ?? '__none__';
        if (_controllers[key] != null &&
            _controllers[key]![item.talla] != null) {
          _controllers[key]![item.talla]!.text = '${item.cantidad}';
        }
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
              content: Text('Error al cargar inventario: $e'),
              backgroundColor: Colors.red),
        );
      }
    }
    if (mounted) setState(() => _loading = false);
  }

  @override
  void dispose() {
    for (final colorMap in _controllers.values) {
      for (final ctrl in colorMap.values) {
        ctrl.dispose();
      }
    }
    super.dispose();
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      final items = <Map<String, dynamic>>[];

      for (final entry in _controllers.entries) {
        final colorId = entry.key == '__none__' ? null : entry.key;
        for (final tallaEntry in entry.value.entries) {
          final cantidad = int.tryParse(tallaEntry.value.text) ?? 0;
          items.add({
            'zapatoId': widget.zapato.id,
            if (colorId != null) 'colorId': colorId,
            'talla': tallaEntry.key,
            'cantidad': cantidad,
          });
        }
      }

      await inventarioService.bulkUpsert(items);

      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
              content: Text('Inventario guardado'),
              backgroundColor: Colors.green),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
              content: Text('Error al guardar: $e'),
              backgroundColor: Colors.red),
        );
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _openScanLoop() async {
    String? colorId;
    String? colorNombre;
    if (_colores.isNotEmpty) {
      final picked = await _pickColorForScan();
      if (picked == null || !mounted) return;
      colorId = picked.colorId;
      colorNombre = picked.color.nombre;
    }

    final changed = await Navigator.push<bool>(
      context,
      MaterialPageRoute(
        builder: (_) => ScanInventarioScreen(
          zapato: widget.zapato,
          colorId: colorId,
          colorNombre: colorNombre,
        ),
      ),
    );
    if (changed == true && mounted) {
      await _loadInventario();
    }
  }

  Future<ZapatoColorModel?> _pickColorForScan() {
    return showDialog<ZapatoColorModel>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('¿Qué color vas a registrar?'),
        content: SizedBox(
          width: double.maxFinite,
          child: Wrap(
            spacing: 12,
            runSpacing: 12,
            children: _colores.map((zc) {
              return GestureDetector(
                onTap: () => Navigator.pop(ctx, zc),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    ColorCircle(color: zc.color, size: 40),
                    const SizedBox(height: 4),
                    Text(zc.color.nombre, style: const TextStyle(fontSize: 11)),
                  ],
                ),
              );
            }).toList(),
          ),
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('Cancelar')),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Inventario', style: TextStyle(fontSize: 18)),
            Text(
              '${widget.zapato.nombre} — ${widget.zapato.modelo}',
              style: TextStyle(
                  fontSize: 12,
                  color: theme.colorScheme.onSurface.withValues(alpha: 0.7)),
            ),
          ],
        ),
        actions: [
          if (widget.zapato.marcaId != null)
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: IconButton.filledTonal(
                onPressed: _openScanLoop,
                icon: const Icon(Icons.qr_code_scanner),
                tooltip: 'Escanear para registrar stock',
              ),
            ),
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: FilledButton.icon(
              onPressed: _saving ? null : _save,
              icon: _saving
                  ? const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(
                          strokeWidth: 2, color: Colors.white))
                  : const Icon(Icons.save, size: 18),
              label: const Text('Guardar'),
            ),
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _tallas.isEmpty
              ? _buildEmptyRange(theme)
              : _buildLineas(theme),
    );
  }

  Widget _buildEmptyRange(ThemeData theme) {
    return Center(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(Icons.straighten, size: 48, color: theme.disabledColor),
          const SizedBox(height: 12),
          Text('Este zapato no tiene rango de tallas definido.',
              style: theme.textTheme.bodyLarge),
          Text('Edita el zapato para configurar medida inicio y fin.',
              style: theme.textTheme.bodySmall),
        ],
      ),
    );
  }

  // Una "línea" por color: tarjeta con su subtotal y sus tallas en cuadrícula.
  Widget _buildLineas(ThemeData theme) {
    final lineas = _colores.isNotEmpty
        ? _colores
            .map((zc) => _Linea(
                  label: zc.color.nombre,
                  colorWidget: ColorCircle(color: zc.color, size: 24),
                  controllers: _controllers[zc.colorId]!,
                ))
            .toList()
        : [
            _Linea(
              label: 'Sin color',
              colorWidget:
                  Icon(Icons.circle_outlined, color: theme.hintColor, size: 24),
              controllers: _controllers['__none__']!,
            ),
          ];

    final todos = Listenable.merge([
      for (final l in lineas) ...l.controllers.values,
    ]);

    return Align(
      alignment: Alignment.topCenter,
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 760),
        child: ListView(
          padding: const EdgeInsets.fromLTRB(12, 12, 12, 24),
          children: [
            AnimatedBuilder(
              animation: todos,
              builder: (_, __) => _ResumenGeneral(lineas: lineas),
            ),
            const SizedBox(height: 12),
            for (final l in lineas) ...[
              _LineaCard(
                linea: l,
                tallas: _tallas,
                expandida: lineas.length == 1,
              ),
              const SizedBox(height: 10),
            ],
          ],
        ),
      ),
    );
  }
}

// ── Modelo de línea (un color) ────────────────────────────────────────────────

class _Linea {
  final String label;
  final Widget colorWidget;
  final Map<double, TextEditingController> controllers;

  const _Linea({
    required this.label,
    required this.colorWidget,
    required this.controllers,
  });

  int cantidad(double t) => int.tryParse(controllers[t]?.text ?? '') ?? 0;
  int get total => controllers.keys.fold(0, (s, t) => s + cantidad(t));
}

// ── Resumen general (sumatoria) ───────────────────────────────────────────────

class _ResumenGeneral extends StatelessWidget {
  final List<_Linea> lineas;

  const _ResumenGeneral({required this.lineas});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final total = lineas.fold(0, (s, l) => s + l.total);
    return NeoCard(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      child: Row(
        children: [
          Icon(Icons.inventory_2_outlined, color: theme.colorScheme.primary),
          const SizedBox(width: 12),
          Expanded(
            child: Text('Total general', style: theme.textTheme.titleSmall),
          ),
          Text(
            '$total',
            style: theme.textTheme.headlineSmall?.copyWith(
              fontWeight: FontWeight.bold,
              color: theme.colorScheme.primary,
            ),
          ),
          const SizedBox(width: 6),
          Text(total == 1 ? 'par' : 'pares', style: theme.textTheme.bodyMedium),
        ],
      ),
    );
  }
}

// ── Tarjeta de línea ──────────────────────────────────────────────────────────

class _LineaCard extends StatelessWidget {
  final _Linea linea;
  final List<double> tallas;
  final bool expandida;

  const _LineaCard(
      {required this.linea, required this.tallas, required this.expandida});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final merged = Listenable.merge(linea.controllers.values.toList());
    return NeoCard(
      padding: EdgeInsets.zero,
      clipBehavior: Clip.antiAlias,
      child: Theme(
        data: theme.copyWith(dividerColor: Colors.transparent),
        child: ExpansionTile(
          initiallyExpanded: expandida,
          tilePadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 2),
          childrenPadding: const EdgeInsets.fromLTRB(12, 0, 12, 14),
          leading: linea.colorWidget,
          title: Text(linea.label, style: theme.textTheme.titleSmall),
          trailing: AnimatedBuilder(
            animation: merged,
            builder: (_, __) {
              final total = linea.total;
              return Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                    decoration: BoxDecoration(
                      color: total > 0
                          ? theme.colorScheme.primaryContainer
                          : theme.colorScheme.surfaceContainerHighest,
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: Text(
                      '$total ${total == 1 ? 'par' : 'pares'}',
                      style: theme.textTheme.labelLarge?.copyWith(
                        fontWeight: FontWeight.bold,
                        color: total > 0
                            ? theme.colorScheme.onPrimaryContainer
                            : theme.hintColor,
                      ),
                    ),
                  ),
                  const SizedBox(width: 4),
                  const Icon(Icons.expand_more),
                ],
              );
            },
          ),
          children: [
            const Divider(height: 1),
            const SizedBox(height: 12),
            LayoutBuilder(
              builder: (ctx, c) {
                const gap = 8.0;
                final cols = (c.maxWidth / 78).floor().clamp(3, 8);
                final w = (c.maxWidth - gap * (cols - 1)) / cols;
                return Wrap(
                  spacing: gap,
                  runSpacing: gap,
                  children: [
                    for (final t in tallas)
                      SizedBox(
                        width: w,
                        child: _TallaTile(
                            talla: t, controller: linea.controllers[t]!),
                      ),
                  ],
                );
              },
            ),
            const SizedBox(height: 10),
            Align(
              alignment: Alignment.centerLeft,
              child: Text(
                'Toca una talla para sumar 1 · mantén presionado para escribir la cantidad',
                style: theme.textTheme.labelSmall
                    ?.copyWith(color: theme.hintColor),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// ── Cuadro de talla ───────────────────────────────────────────────────────────

class _TallaTile extends StatelessWidget {
  final double talla;
  final TextEditingController controller;

  const _TallaTile({required this.talla, required this.controller});

  int get _value => int.tryParse(controller.text) ?? 0;

  void _set(int v) => controller.text = '${v < 0 ? 0 : v}';

  Future<void> _escribir(BuildContext context) async {
    final ctrl = TextEditingController(text: _value == 0 ? '' : '$_value');
    final result = await showDialog<int>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Talla MX ${formatTalla(talla)}'),
        content: TextField(
          controller: ctrl,
          autofocus: true,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'Cantidad de pares'),
          onSubmitted: (v) => Navigator.pop(ctx, int.tryParse(v) ?? 0),
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('Cancelar')),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, int.tryParse(ctrl.text) ?? 0),
            child: const Text('Aceptar'),
          ),
        ],
      ),
    );
    ctrl.dispose();
    if (result != null) _set(result);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return ValueListenableBuilder<TextEditingValue>(
      valueListenable: controller,
      builder: (_, __, ___) {
        final value = _value;
        final hasStock = value > 0;
        return Material(
          color: hasStock
              ? theme.colorScheme.primaryContainer.withValues(alpha: 0.45)
              : theme.colorScheme.surfaceContainerLow,
          borderRadius: BorderRadius.circular(10),
          child: InkWell(
            borderRadius: BorderRadius.circular(10),
            onTap: () => _set(value + 1),
            onLongPress: () => _escribir(context),
            child: Container(
              height: 58,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(10),
                border: Border.all(
                  color: hasStock
                      ? theme.colorScheme.primary.withValues(alpha: 0.55)
                      : theme.colorScheme.outline.withValues(alpha: 0.25),
                ),
              ),
              child: Stack(
                children: [
                  Positioned(
                    left: 8,
                    top: 5,
                    child: Text(
                      formatTalla(talla),
                      style: theme.textTheme.labelMedium?.copyWith(
                        fontWeight: FontWeight.bold,
                        color: theme.colorScheme.primary,
                      ),
                    ),
                  ),
                  Align(
                    alignment: Alignment.bottomCenter,
                    child: Padding(
                      padding: const EdgeInsets.only(bottom: 5),
                      child: Text(
                        '$value',
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.w700,
                          color: hasStock
                              ? theme.colorScheme.onSurface
                              : theme.hintColor,
                        ),
                      ),
                    ),
                  ),
                  if (hasStock)
                    Positioned(
                      right: 0,
                      top: 0,
                      child: InkWell(
                        borderRadius: BorderRadius.circular(10),
                        onTap: () => _set(value - 1),
                        child: SizedBox(
                          width: 30,
                          height: 28,
                          child: Icon(Icons.remove_circle_outline,
                              size: 16, color: theme.colorScheme.primary),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}
