import 'dart:async';

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:intl/intl.dart';
import 'package:zapateria_flutter/components/neo_style.dart';
import 'package:zapateria_flutter/models/cupon_models.dart';
import 'package:zapateria_flutter/services/cupon_service.dart';
import 'package:zapateria_flutter/utils/phone_utils.dart';
import 'package:zapateria_flutter/utils/price_utils.dart';

/// Cupones de la tienda: de quién son, dónde está su QR y si ya se canjearon.
class CuponesScreen extends StatefulWidget {
  const CuponesScreen({super.key});

  @override
  State<CuponesScreen> createState() => _CuponesScreenState();
}

class _CuponesScreenState extends State<CuponesScreen> {
  static const int _perPage = 12;

  /// null = todos; si no, lo que entiende el servidor (ACTIVO, CANJEADO, VENCIDO).
  String? _filtro = 'ACTIVO';
  final _busqueda = TextEditingController();
  Timer? _espera;

  CuponPage? _pagina;
  bool _cargando = true;
  String? _error;
  int _page = 0;

  @override
  void initState() {
    super.initState();
    _cargar();
  }

  @override
  void dispose() {
    _espera?.cancel();
    _busqueda.dispose();
    super.dispose();
  }

  Future<void> _cargar() async {
    setState(() {
      _cargando = true;
      _error = null;
    });
    try {
      final p = await cuponService.listar(
          q: _busqueda.text, estado: _filtro, page: _page + 1, limit: _perPage);
      if (!mounted) return;
      setState(() => _pagina = p);
    } catch (e) {
      if (mounted) setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _cargando = false);
    }
  }

  /// Espera a que termine de escribir para no pedir al servidor por cada letra.
  void _alEscribir(String _) {
    _espera?.cancel();
    _espera = Timer(const Duration(milliseconds: 400), () {
      _page = 0;
      _cargar();
    });
  }

  void _cambiarFiltro(String? f) {
    setState(() {
      _filtro = f;
      _page = 0;
    });
    _cargar();
  }

  @override
  Widget build(BuildContext context) {
    final p = _pagina;
    final resumen = p?.resumen ?? const <String, int>{};
    final disponibles = resumen['ACTIVO'] ?? 0;
    final canjeados = (resumen['USADO'] ?? 0) + (resumen['REEMPLAZADO'] ?? 0);

    final lista = _error != null
        ? Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                Text(_error!, textAlign: TextAlign.center),
                const SizedBox(height: 12),
                OutlinedButton(onPressed: _cargar, child: const Text('Reintentar')),
              ]),
            ),
          )
        : (p == null || (p.data.isEmpty && !_cargando))
            ? Center(
                child: Text(
                  _busqueda.text.trim().isEmpty
                      ? 'No hay cupones en esta lista'
                      : 'Ningún cupón coincide con la búsqueda',
                  style: Theme.of(context).textTheme.bodyMedium,
                ),
              )
            : RefreshIndicator(
                onRefresh: _cargar,
                child: ListView.builder(
                  padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
                  itemCount: p.data.length,
                  itemBuilder: (_, i) => _CuponCard(cupon: p.data[i]),
                ),
              );

    final cuerpo = Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 12, 12, 0),
          child: TextField(
            controller: _busqueda,
            onChanged: _alEscribir,
            textInputAction: TextInputAction.search,
            decoration: InputDecoration(
              prefixIcon: const Icon(Icons.search),
              hintText: 'Buscar por código, nombre o teléfono',
              suffixIcon: _busqueda.text.isEmpty
                  ? null
                  : IconButton(
                      icon: const Icon(Icons.clear),
                      onPressed: () {
                        _busqueda.clear();
                        _alEscribir('');
                        setState(() {});
                      },
                    ),
            ),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 10, 12, 0),
          child: SizedBox(
            width: double.infinity,
            child: SegmentedButton<String?>(
              showSelectedIcon: false,
              segments: [
                ButtonSegment(value: 'ACTIVO', label: Text('Disponibles ($disponibles)')),
                ButtonSegment(value: 'CANJEADO', label: Text('Canjeados ($canjeados)')),
                ButtonSegment(value: 'VENCIDO', label: Text('Vencidos (${resumen['VENCIDO'] ?? 0})')),
                const ButtonSegment(value: null, label: Text('Todos')),
              ],
              selected: {_filtro},
              onSelectionChanged: (s) => _cambiarFiltro(s.first),
            ),
          ),
        ),
        if (p != null && p.saldoActivo > 0)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
            child: Align(
              alignment: Alignment.centerLeft,
              child: Text(
                'Por canjear en cupones disponibles: \$${formatPrice(p.saldoActivo)}',
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ),
          ),
        if (_cargando) const Padding(padding: EdgeInsets.only(top: 8), child: LinearProgressIndicator()),
        Expanded(child: lista),
      ],
    );

    return Scaffold(
      appBar: AppBar(title: const Text('Cupones')),
      body: kIsWeb
          ? Align(
              alignment: Alignment.topCenter,
              child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 1000), child: cuerpo),
            )
          : cuerpo,
      bottomNavigationBar: (p != null && p.totalPages > 1)
          ? NeoPaginator(
              page: _page,
              totalPages: p.totalPages,
              onPageChanged: (n) {
                setState(() => _page = n);
                _cargar();
              },
            )
          : null,
    );
  }
}

class _CuponCard extends StatelessWidget {
  final CuponLista cupon;
  const _CuponCard({required this.cupon});

  Color get _color {
    switch (cupon.estado) {
      case 'USADO':
      case 'REEMPLAZADO':
        return Colors.blue;
      case 'VENCIDO':
        return Colors.grey;
      default:
        return Colors.green;
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final dia = DateFormat('dd/MM/yyyy', 'es_MX');
    final diaHora = DateFormat('dd/MM/yy HH:mm', 'es_MX');
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: SelectableText(cupon.codigo,
                      style: const TextStyle(
                          fontFamily: 'monospace', fontWeight: FontWeight.w800, fontSize: 15)),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: _color.withValues(alpha: 0.15),
                    border: Border.all(color: _color, width: 1.5),
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: Text(cupon.etiqueta,
                      style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: _color)),
                ),
              ],
            ),
            const SizedBox(height: 6),
            Text(
              [
                if (cupon.clienteNombre.isNotEmpty) cupon.clienteNombre,
                if (cupon.clienteTelefono.isNotEmpty) formatTelefono(cupon.clienteTelefono),
              ].join(' · '),
              style: theme.textTheme.bodyMedium,
            ),
            const SizedBox(height: 6),
            Text(
              'Monto \$${formatPrice(cupon.montoInicial)} · Saldo \$${formatPrice(cupon.saldo)}',
              style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600),
            ),
            if (cupon.vence != null)
              Text('Vence: ${dia.format(cupon.vence!)}', style: theme.textTheme.bodySmall),
            if (cupon.apartadoFolio != null)
              Text('Viene del apartado ${cupon.apartadoFolio}', style: theme.textTheme.bodySmall),
            if (cupon.canjes.isNotEmpty) ...[
              const SizedBox(height: 8),
              Text('Canjes', style: theme.textTheme.labelLarge),
              for (final c in cupon.canjes)
                Text(
                  '• Venta ${c.ventaFolio}'
                  '${c.fecha != null ? ' · ${diaHora.format(c.fecha!)}' : ''}'
                  ' · \$${formatPrice(c.monto)}',
                  style: theme.textTheme.bodySmall,
                ),
            ],
            if (cupon.reemplazadoPor != null)
              Text('Lo que sobró pasó al cupón ${cupon.reemplazadoPor}',
                  style: theme.textTheme.bodySmall?.copyWith(fontStyle: FontStyle.italic)),
            if (cupon.disponible && cupon.notificadoEn == null)
              Text('Aún no se le ha enviado por WhatsApp',
                  style: theme.textTheme.bodySmall?.copyWith(color: Colors.orange.shade800)),
            const SizedBox(height: 8),
            Align(
              alignment: Alignment.centerRight,
              child: TextButton.icon(
                icon: const Icon(Icons.qr_code_2),
                label: const Text('Ver QR'),
                onPressed: () => _verQr(context, cupon),
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _verQr(BuildContext context, CuponLista c) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(16))),
      builder: (_) => _QrSheet(cupon: c),
    );
  }
}

class _QrSheet extends StatelessWidget {
  final CuponLista cupon;
  const _QrSheet({required this.cupon});

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(cupon.clienteNombre.isEmpty ? 'Cupón' : cupon.clienteNombre,
                style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 4),
            Text('Saldo \$${formatPrice(cupon.saldo)} · ${cupon.etiqueta}',
                style: Theme.of(context).textTheme.bodyMedium),
            const SizedBox(height: 16),
            FutureBuilder<String>(
              future: cuponService.qrUrl(cupon.codigo),
              builder: (context, snap) {
                if (snap.hasError) {
                  return Text(snap.error.toString().replaceFirst('Exception: ', ''),
                      textAlign: TextAlign.center);
                }
                if (!snap.hasData) {
                  return const SizedBox(
                      height: 240, child: Center(child: CircularProgressIndicator()));
                }
                return Container(
                  color: Colors.white,
                  padding: const EdgeInsets.all(8),
                  child: Image.network(snap.data!,
                      width: 240,
                      height: 240,
                      errorBuilder: (_, __, ___) => const SizedBox(
                          height: 240, child: Center(child: Text('No se pudo mostrar el QR')))),
                );
              },
            ),
            const SizedBox(height: 12),
            SelectableText(cupon.codigo,
                style: const TextStyle(fontFamily: 'monospace', fontWeight: FontWeight.w800)),
            const SizedBox(height: 8),
            TextButton.icon(
              icon: const Icon(Icons.copy, size: 18),
              label: const Text('Copiar código'),
              onPressed: () {
                Clipboard.setData(ClipboardData(text: cupon.codigo));
                ScaffoldMessenger.of(context)
                    .showSnackBar(const SnackBar(content: Text('Código copiado')));
              },
            ),
          ],
        ),
      ),
    );
  }
}
