import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:zapateria_flutter/components/neo_style.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import 'package:zapateria_flutter/models/models.dart';
import 'package:zapateria_flutter/models/ticket_data.dart';
import 'package:zapateria_flutter/providers/cart_provider.dart';
import 'package:zapateria_flutter/screens/ticket_screen.dart';
import 'package:zapateria_flutter/screens/apartados_screen.dart';
import 'package:zapateria_flutter/components/apartado_dialogs.dart';
import 'package:zapateria_flutter/services/apartado_service.dart';
import 'package:zapateria_flutter/services/inversionista_service.dart';
import 'package:zapateria_flutter/services/venta_service.dart';
import 'package:zapateria_flutter/components/zapato_image.dart';
import 'package:zapateria_flutter/utils/price_utils.dart';
import 'package:zapateria_flutter/utils/error_utils.dart';
import 'package:zapateria_flutter/utils/sin_stock.dart';

class CartScreen extends StatefulWidget {
  const CartScreen({super.key});

  @override
  State<CartScreen> createState() => _CartScreenState();
}

class _CartScreenState extends State<CartScreen> {
  List<InversionistaModel> _inversionistas = [];
  final TextEditingController _montoTarjetaCtrl = TextEditingController();
  final TextEditingController _billeteCtrl = TextEditingController();

  /// En celular el carrito va en dos pasos: 0 = revisar los pares, 1 = cobrar.
  int _paso = 0;

  /// Pares que el vendedor ya marcó como revisados (por la llave de la línea).
  final Set<String> _revisados = {};

  @override
  void initState() {
    super.initState();
    _loadInversionistas();
    // Rebuild on every keystroke so calculated values update in real time
    _montoTarjetaCtrl.addListener(() => setState(() {}));
    _billeteCtrl.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    _montoTarjetaCtrl.dispose();
    _billeteCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadInversionistas() async {
    try {
      final list = await inversionistaService.getActivos();
      if (mounted) setState(() => _inversionistas = list);
    } catch (_) {}
  }

  double get _montoTarjeta =>
      double.tryParse(_montoTarjetaCtrl.text.replaceAll(',', '.')) ?? 0;

  double _montoEfectivo(double total) {
    return total - _montoTarjeta;
  }

  Future<void> _checkout(BuildContext context) async {
    final cart = context.read<CartProvider>();
    if (cart.items.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('El carrito está vacío')));
      return;
    }
    if (cart.tipoPrecio == TipoPrecio.inversionista && cart.inversionistaId == null) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Selecciona un inversionista')));
      return;
    }

    // El cupón cubre una parte (o todo); efectivo/tarjeta/mixto cubren SOLO lo que falta.
    final restante = cart.restantePorCobrar;
    final montoCupon = cart.montoCupon;
    final cuponCodigo = cart.cupon?.codigo;
    final cuponSaldoRestante = cart.saldoCuponRestante;
    final soloCupon = cart.cupon != null && restante <= 0;
    final metodoPago = soloCupon ? MetodoPago.efectivo : cart.metodoPago;

    double montoTarjeta = 0;
    if (soloCupon) {
      montoTarjeta = 0;
    } else if (cart.metodoPago == MetodoPago.tarjeta) {
      montoTarjeta = restante;
    } else if (cart.metodoPago == MetodoPago.mixto) {
      montoTarjeta = _montoTarjeta;
      if (montoTarjeta <= 0) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Ingresa el monto con tarjeta')));
        return;
      }
      if (montoTarjeta >= restante) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Para pago total con tarjeta selecciona "Tarjeta"')));
        return;
      }
    }

    // Capture ticket data before clearing cart
    final efectivoAmount = soloCupon
        ? 0.0
        : (cart.metodoPago == MetodoPago.mixto
            ? _montoEfectivo(restante)
            : (cart.metodoPago == MetodoPago.efectivo ? restante : 0.0));
    final billete = soloCupon ? 0.0 : (double.tryParse(_billeteCtrl.text.replaceAll(',', '.')) ?? 0);
    final cambio = billete > 0 ? billete - efectivoAmount : null;

    String? invNombre;
    if (cart.inversionistaId != null) {
      try {
        invNombre = _inversionistas
            .firstWhere((i) => i.id == cart.inversionistaId)
            .nombre;
      } catch (_) {}
    }

    final ticketItems = cart.items.map((i) => TicketItem(
      nombre: i.zapato.nombre,
      modelo: i.zapato.modelo,
      color: i.colorNombre,
      talla: i.talla,
      cantidad: i.cantidad,
      precioUnitario: i.precioUnitario,
    )).toList();

    try {
      final folio = 'V-${DateTime.now().millisecondsSinceEpoch}';
      final fecha = DateTime.now();
      await ventaService.create(
        folio: folio,
        tipoPrecio: cart.tipoPrecio,
        inversionistaId: cart.inversionistaId,
        items: cart.items.map((i) => VentaItemDto(
          zapatoId: i.zapato.id,
          cantidad: i.cantidad,
          precioUnitario: i.precioUnitario,
          colorId: i.colorId,
          talla: i.talla,
        )).toList(),
        metodoPago: metodoPago,
        montoTarjeta: montoTarjeta,
        cuponCodigo: cuponCodigo,
        cuponMonto: montoCupon,
      );

      final ticket = TicketData(
        folio: folio,
        fecha: fecha,
        items: ticketItems,
        total: cart.total,
        metodoPago: soloCupon ? 'Cupón' : _metodoPagoLabel(metodoPago),
        montoTarjeta: montoTarjeta > 0 ? montoTarjeta : null,
        montoCupon: montoCupon > 0 ? montoCupon : null,
        cuponCodigo: cuponCodigo,
        cuponSaldoRestante: cuponSaldoRestante > 0 ? cuponSaldoRestante : null,
        montoRecibido: billete > 0 ? billete : null,
        cambio: cambio != null && cambio >= 0 ? cambio : null,
        tipoPrecio: _tipoPrecioLabel(cart.tipoPrecio),
        inversionistaNombre: invNombre,
      );

      cart.clearCart();
      _montoTarjetaCtrl.clear();
      _billeteCtrl.clear();
      _paso = 0;
      _revisados.clear();

      if (context.mounted) {
        Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => TicketScreen(ticket: ticket)),
        );
      }
    } catch (e) {
      if (context.mounted && !await _avisoSinStock(context, cart, e)) {
        if (context.mounted) {
          ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(friendlyError(e))));
        }
      }
    }
  }

  /// Si el servidor rechazó porque ya no hay stock (otro vendedor se llevó el par), explica qué
  /// falta y deja ajustar el carrito de un toque. Devuelve true si era ese caso.
  Future<bool> _avisoSinStock(BuildContext context, CartProvider cart, Object error) async {
    final faltantes = faltantesDeError(error);
    if (faltantes == null) return false;
    final lineas = mensajesDeStock(error);
    final ajustar = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Ya no hay stock suficiente'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text('Otro vendedor se llevó estos pares antes. La venta NO se registró y no se cobró nada.'),
              const SizedBox(height: 12),
              for (final l in lineas)
                Padding(padding: const EdgeInsets.only(bottom: 6), child: Text('• $l')),
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Revisar yo')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Ajustar mi carrito')),
        ],
      ),
    );
    if (ajustar == true) {
      final n = ajustarCarrito(cart, faltantes);
      if (mounted) setState(() => _paso = 0);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
          content: Text(n == 1 ? 'Carrito ajustado (1 línea)' : 'Carrito ajustado ($n líneas)'),
        ));
      }
    }
    return true;
  }

  Future<void> _apartar(BuildContext context) async {
    final cart = context.read<CartProvider>();
    if (cart.items.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('El carrito está vacío')));
      return;
    }
    if (cart.tipoPrecio == TipoPrecio.inversionista && cart.inversionistaId == null) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Selecciona un inversionista')));
      return;
    }
    // El cupón se canjea en una venta, no en un apartado: se avisa en vez de ignorarlo en silencio.
    if (cart.cupon != null) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
          content: Text('El cupón solo se aplica al cobrar. Quítalo para apartar o cobra la venta.')));
      return;
    }
    final data = await showNuevoApartadoDialog(context, total: cart.total);
    if (data == null || !context.mounted) return;

    try {
      final apartado = await apartadoService.create(
        folio: 'A-${DateTime.now().millisecondsSinceEpoch}',
        clienteNombre: data.clienteNombre,
        clienteTelefono: data.clienteTelefono,
        tipoPrecio: cart.tipoPrecio,
        inversionistaId: cart.inversionistaId,
        items: cart.items.map((i) => VentaItemDto(
          zapatoId: i.zapato.id,
          cantidad: i.cantidad,
          precioUnitario: i.precioUnitario,
          colorId: i.colorId,
          talla: i.talla,
        )).toList(),
        abonoInicial: data.abono,
        metodoAbono: data.metodo,
      );
      cart.clearCart();
      _montoTarjetaCtrl.clear();
      _billeteCtrl.clear();
      _paso = 0;
      _revisados.clear();
      if (context.mounted) {
        Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => TicketScreen(ticket: ticketFromApartado(apartado))),
        );
      }
    } catch (e) {
      if (context.mounted && await _avisoSinStock(context, cart, e)) return;
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(apartadoErrorMessage(e))));
      }
    }
  }

  String _metodoPagoLabel(MetodoPago mp) {
    switch (mp) {
      case MetodoPago.efectivo: return 'Efectivo';
      case MetodoPago.tarjeta: return 'Tarjeta';
      case MetodoPago.mixto: return 'Mixto';
    }
  }

  void _showTipoPrecioSheet(BuildContext context, CartProvider cart) {
    showModalBottomSheet(
      context: context,
      builder: (_) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Padding(
              padding: EdgeInsets.all(16),
              child: Text('Tipo de precio', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
            ),
            for (final tipo in TipoPrecio.values)
              ListTile(
                leading: Icon(
                  cart.tipoPrecio == tipo ? Icons.radio_button_checked : Icons.radio_button_off,
                  color: Theme.of(context).colorScheme.primary,
                ),
                title: Text(_tipoPrecioLabel(tipo)),
                onTap: () {
                  cart.setTipoPrecio(tipo);
                  if (tipo != TipoPrecio.inversionista) cart.setInversionista(null);
                  Navigator.pop(context);
                },
              ),
            const SizedBox(height: 8),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final cart = context.watch<CartProvider>();

    if (cart.items.isEmpty) {
      return Scaffold(
        appBar: AppBar(title: const Text('Carrito de Compras')),
        body: Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(Icons.shopping_basket, size: 64, color: theme.disabledColor),
              const SizedBox(height: 16),
              Text('El carrito está vacío', style: theme.textTheme.bodyLarge),
            ],
          ),
        ),
      );
    }

    final dosPasos = !(kIsWeb && MediaQuery.of(context).size.width >= 700);
    return Scaffold(
      appBar: AppBar(
        title: Text(!dosPasos
            ? 'Carrito de Compras'
            : (_paso == 0 ? 'Revisar pares' : 'Cobrar')),
        leading: dosPasos && _paso == 1
            ? IconButton(
                icon: const Icon(Icons.arrow_back),
                tooltip: 'Volver a revisar',
                onPressed: () => setState(() => _paso = 0),
              )
            : null,
        bottom: dosPasos
            ? PreferredSize(
                preferredSize: const Size.fromHeight(26),
                child: Padding(
                  padding: const EdgeInsets.only(bottom: 6),
                  child: Text('Paso ${_paso + 1} de 2', style: theme.textTheme.bodySmall),
                ),
              )
            : null,
      ),
      // Dos columnas (lista + resumen fijo de 340 px) solo caben en web ancha; en celular o en
      // un navegador angosto la lista se aplastaba, así que ahí se usa el diseño de una columna.
      body: !dosPasos
          ? _buildWebLayout(context, cart, theme)
          : (_paso == 0 ? _buildRevisar(context, cart, theme) : _buildCobrar(context, cart, theme)),
    );
  }

  Widget _buildWebLayout(BuildContext context, CartProvider cart, ThemeData theme) {
    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 1100),
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                flex: 3,
                child: NeoCard(
                  padding: EdgeInsets.zero,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Padding(
                        padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
                        child: Text('Productos (${cart.items.length})', style: theme.textTheme.titleMedium),
                      ),
                      const Divider(),
                      ...cart.items.map((item) => _WebCartItem(item: item, cart: cart, theme: theme)),
                    ],
                  ),
                ),
              ),
              const SizedBox(width: 20),
              SizedBox(
                width: 340,
                child: NeoCard(
                  padding: EdgeInsets.zero,
                  child: Padding(
                    padding: const EdgeInsets.all(20),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text('Resumen', style: theme.textTheme.titleLarge),
                        const Divider(height: 24),
                        _buildPaymentControls(context, cart, theme),
                        const Divider(height: 24),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text('Total', style: theme.textTheme.titleLarge),
                            Text('\$${formatPrice(cart.total)}',
                                style: theme.textTheme.titleLarge?.copyWith(
                                    color: Colors.green.shade700, fontWeight: FontWeight.bold)),
                          ],
                        ),
                        if (cart.cupon != null)
                          Padding(
                            padding: const EdgeInsets.only(top: 6),
                            child: Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text('Por cobrar', style: theme.textTheme.titleMedium),
                                Text('\$${formatPrice(cart.restantePorCobrar)}',
                                    style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold)),
                              ],
                            ),
                          ),
                        const SizedBox(height: 20),
                        SizedBox(
                          width: double.infinity,
                          child: ElevatedButton(
                            onPressed: () => _checkout(context),
                            style: ElevatedButton.styleFrom(
                                padding: const EdgeInsets.symmetric(vertical: 14)),
                            child: const Text('Finalizar Venta',
                                style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
                          ),
                        ),
                        const SizedBox(height: 8),
                        SizedBox(
                          width: double.infinity,
                          child: OutlinedButton.icon(
                            onPressed: () => _apartar(context),
                            icon: const Icon(Icons.bookmark_add_outlined),
                            label: const Text('Apartar'),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  // ── Paso 1: revisar par por par ────────────────────────────────────────────

  String _tallaTexto(double t) => t % 1 == 0 ? t.toInt().toString() : t.toString();

  Widget _buildRevisar(BuildContext context, CartProvider cart, ThemeData theme) {
    final t = NeoTheme.of(context);
    _revisados.removeWhere((k) => !cart.items.any((i) => i.key == k));
    final total = cart.items.length;
    final hechos = _revisados.length;
    final pares = cart.items.fold(0, (s, i) => s + i.cantidad);
    final todos = hechos == total;

    return Column(
      children: [
        Expanded(
          child: ListView.builder(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
            itemCount: cart.items.length,
            itemBuilder: (context, index) => _tarjetaRevisar(cart.items[index], cart, theme, t),
          ),
        ),
        Container(
          padding: EdgeInsets.fromLTRB(16, 12, 16, 14 + MediaQuery.of(context).padding.bottom),
          decoration: BoxDecoration(color: t.paper, border: Border(top: BorderSide(color: t.border))),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text('\$${formatPrice(cart.total)}',
                        style: theme.textTheme.titleLarge?.copyWith(color: t.accent, fontWeight: FontWeight.w700)),
                    Text(
                      '$pares ${pares == 1 ? 'par' : 'pares'} · ${todos ? 'todo revisado' : '$hechos de $total revisados'}',
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: todos ? t.accent : t.muted,
                        fontWeight: todos ? FontWeight.w600 : FontWeight.w400,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              SizedBox(
                height: 50,
                child: ElevatedButton.icon(
                  onPressed: () => setState(() => _paso = 1),
                  icon: const Icon(Icons.arrow_forward, size: 20),
                  iconAlignment: IconAlignment.end,
                  label: const Text('Continuar'),
                  style: ElevatedButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 20)),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _tarjetaRevisar(CartItem item, CartProvider cart, ThemeData theme, NeoTheme t) {
    final ok = _revisados.contains(item.key);
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: NeoCard(
        padding: const EdgeInsets.all(12),
        color: ok ? t.accentSoft : null,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                ZapatoImage(imageUrl: item.zapato.foto, height: 76, width: 76, borderRadius: 8),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(item.zapato.nombre, style: theme.textTheme.titleMedium, maxLines: 2, overflow: TextOverflow.ellipsis),
                      Text(item.zapato.modelo, style: theme.textTheme.bodySmall),
                      const SizedBox(height: 6),
                      if (item.colorNombre != null || item.talla != null)
                        Text(
                          [
                            if (item.colorNombre != null) item.colorNombre!,
                            if (item.talla != null) 'Talla ${_tallaTexto(item.talla!)}',
                          ].join('  ·  '),
                          style: theme.textTheme.titleMedium?.copyWith(color: t.accent, fontWeight: FontWeight.w700),
                        ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                // Marca de "ya lo revisé"
                InkWell(
                  borderRadius: BorderRadius.circular(24),
                  onTap: () {
                    HapticFeedback.selectionClick();
                    setState(() => ok ? _revisados.remove(item.key) : _revisados.add(item.key));
                  },
                  child: Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: ok ? t.accent : t.paper,
                      border: Border.all(color: ok ? t.accent : t.border, width: 1.5),
                    ),
                    child: Icon(Icons.check, color: ok ? t.onAccent : t.muted, size: 24),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                NeoIconButton(
                  icon: Icons.remove,
                  tooltip: 'Quitar un par',
                  size: 40,
                  onTap: () => cart.updateQuantity(item.key, item.cantidad - 1),
                ),
                SizedBox(
                  width: 44,
                  child: Text('${item.cantidad}',
                      textAlign: TextAlign.center, style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700)),
                ),
                NeoIconButton(
                  icon: Icons.add,
                  tooltip: 'Agregar un par',
                  size: 40,
                  onTap: () => cart.updateQuantity(item.key, item.cantidad + 1),
                ),
                const Spacer(),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Text('\$${formatPrice(item.subtotal)}',
                        style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
                    if (item.cantidad > 1)
                      Text('${item.cantidad} × \$${formatPrice(item.precioUnitario)}', style: theme.textTheme.bodySmall),
                  ],
                ),
                const SizedBox(width: 4),
                IconButton(
                  icon: const Icon(Icons.delete_outline, color: Colors.red),
                  tooltip: 'Quitar del carrito',
                  onPressed: () => cart.removeItem(item.key),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  // ── Paso 2: cobrar ─────────────────────────────────────────────────────────

  Widget _buildCobrar(BuildContext context, CartProvider cart, ThemeData theme) {
    final t = NeoTheme.of(context);
    final pares = cart.items.fold(0, (s, i) => s + i.cantidad);
    return Column(
      children: [
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Resumen de lo revisado, una línea por par; para corregir se vuelve al paso 1.
                NeoCard(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Text('$pares ${pares == 1 ? 'par' : 'pares'}', style: theme.textTheme.titleMedium),
                          const Spacer(),
                          TextButton.icon(
                            onPressed: () => setState(() => _paso = 0),
                            icon: const Icon(Icons.edit_outlined, size: 18),
                            label: const Text('Cambiar'),
                          ),
                        ],
                      ),
                      for (final i in cart.items)
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 3),
                          child: Row(
                            children: [
                              Expanded(
                                child: Text(
                                  '${i.cantidad}×  ${i.zapato.nombre}'
                                  '${i.colorNombre != null ? ' · ${i.colorNombre}' : ''}'
                                  '${i.talla != null ? ' · T${_tallaTexto(i.talla!)}' : ''}',
                                  style: theme.textTheme.bodySmall,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                              Text('\$${formatPrice(i.subtotal)}', style: theme.textTheme.bodySmall),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                NeoCard(
                  padding: const EdgeInsets.all(16),
                  child: _buildPaymentControls(context, cart, theme),
                ),
              ],
            ),
          ),
        ),
        Container(
          padding: EdgeInsets.fromLTRB(16, 12, 16, 14 + MediaQuery.of(context).padding.bottom),
          decoration: BoxDecoration(color: t.paper, border: Border(top: BorderSide(color: t.border))),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text('Total', style: theme.textTheme.titleLarge),
                  Text('\$${formatPrice(cart.total)}',
                      style: theme.textTheme.headlineSmall?.copyWith(color: t.accent, fontWeight: FontWeight.w700)),
                ],
              ),
              if (cart.cupon != null)
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('Cupón: -\$${formatPrice(cart.montoCupon)}', style: theme.textTheme.bodyMedium),
                    Text('Por cobrar: \$${formatPrice(cart.restantePorCobrar)}',
                        style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w700)),
                  ],
                ),
              const SizedBox(height: 10),
              ElevatedButton(
                onPressed: () => _checkout(context),
                style: ElevatedButton.styleFrom(minimumSize: const Size.fromHeight(50)),
                child: const Text('Finalizar Venta', style: TextStyle(fontSize: 17)),
              ),
              const SizedBox(height: 8),
              OutlinedButton.icon(
                onPressed: () => _apartar(context),
                style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(44)),
                icon: const Icon(Icons.bookmark_add_outlined),
                label: const Text('Apartar'),
              ),
            ],
          ),
        ),
      ],
    );
  }

  // ── Payment controls (shared between web and mobile) ──────────────────────

  Widget _buildPaymentControls(BuildContext context, CartProvider cart, ThemeData theme) {
    final restante = cart.restantePorCobrar;
    final efectivoAmount = cart.metodoPago == MetodoPago.mixto
        ? _montoEfectivo(restante)
        : (cart.metodoPago == MetodoPago.efectivo ? restante : 0.0);

    final billete = double.tryParse(_billeteCtrl.text.replaceAll(',', '.')) ?? 0;
    final cambio = billete > 0 ? billete - efectivoAmount : 0.0;
    final cambioValido = cambio >= 0;
    final cupon = cart.cupon;
    final soloCupon = cupon != null && restante <= 0;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // Cupón aplicado: descuento y lo que falta por cobrar
        if (cupon != null) ...[
          Container(
            padding: const EdgeInsets.fromLTRB(12, 8, 4, 8),
            decoration: BoxDecoration(
              color: Colors.orange.shade50,
              borderRadius: BorderRadius.circular(8),
              border: Border.all(color: Colors.orange.shade200),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Icon(Icons.confirmation_number_outlined, size: 18, color: Colors.orange.shade800),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text('Cupón (${cupon.codigo}): -\$${formatPrice(cart.montoCupon)}',
                          style: theme.textTheme.bodyMedium?.copyWith(
                              fontWeight: FontWeight.w600, color: Colors.orange.shade900)),
                    ),
                    IconButton(
                      icon: const Icon(Icons.close, size: 18),
                      tooltip: 'Quitar cupón',
                      visualDensity: VisualDensity.compact,
                      onPressed: () {
                        context.read<CartProvider>().quitarCupon();
                        _montoTarjetaCtrl.clear();
                        _billeteCtrl.clear();
                      },
                    ),
                  ],
                ),
                Text(
                  soloCupon ? 'El cupón cubre todo: no hay nada por cobrar' : 'Falta por cobrar: \$${formatPrice(restante)}',
                  style: theme.textTheme.bodySmall?.copyWith(fontWeight: FontWeight.w600),
                ),
                if (cart.saldoCuponRestante > 0)
                  Text('Le sobran \$${formatPrice(cart.saldoCuponRestante)} en un cupón nuevo (se envía por WhatsApp)',
                      style: theme.textTheme.bodySmall),
              ],
            ),
          ),
          const SizedBox(height: 12),
        ],
        // Tipo precio
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text('Tipo de precio:', style: theme.textTheme.bodyMedium),
            TextButton(
              onPressed: () => _showTipoPrecioSheet(context, cart),
              style: TextButton.styleFrom(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                backgroundColor: theme.colorScheme.primaryContainer,
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(_tipoPrecioLabel(cart.tipoPrecio),
                      style: TextStyle(color: theme.colorScheme.primary, fontWeight: FontWeight.bold)),
                  const SizedBox(width: 4),
                  Icon(Icons.arrow_drop_down, color: theme.colorScheme.primary, size: 18),
                ],
              ),
            ),
          ],
        ),
        if (cart.tipoPrecio == TipoPrecio.inversionista && _inversionistas.isNotEmpty) ...[
          const SizedBox(height: 8),
          DropdownButtonFormField<String>(
            value: cart.inversionistaId,
            decoration: const InputDecoration(
              labelText: 'Inversionista',
              border: OutlineInputBorder(),
              isDense: true,
              contentPadding: EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            ),
            items: _inversionistas
                .map((inv) => DropdownMenuItem(value: inv.id, child: Text(inv.nombre)))
                .toList(),
            onChanged: (id) => context.read<CartProvider>().setInversionista(id),
          ),
        ],
        if (!soloCupon) ...[
        const SizedBox(height: 12),
        // Método de pago
        Text('Método de pago:', style: theme.textTheme.bodyMedium),
        const SizedBox(height: 8),
        SegmentedButton<MetodoPago>(
          showSelectedIcon: false,
          style: SegmentedButton.styleFrom(
            padding: const EdgeInsets.symmetric(horizontal: 8),
            visualDensity: VisualDensity.compact,
          ),
          segments: const [
            ButtonSegment(
              value: MetodoPago.efectivo,
              icon: Icon(Icons.payments_outlined, size: 16),
              label: Text('Efectivo', style: TextStyle(fontSize: 12)),
            ),
            ButtonSegment(
              value: MetodoPago.tarjeta,
              icon: Icon(Icons.credit_card, size: 16),
              label: Text('Tarjeta', style: TextStyle(fontSize: 12)),
            ),
            ButtonSegment(
              value: MetodoPago.mixto,
              icon: Icon(Icons.swap_horiz, size: 16),
              label: Text('Mixto', style: TextStyle(fontSize: 12)),
            ),
          ],
          selected: {cart.metodoPago},
          onSelectionChanged: (s) {
            context.read<CartProvider>().setMetodoPago(s.first);
            _montoTarjetaCtrl.clear();
            _billeteCtrl.clear();
          },
        ),

        // Monto tarjeta (solo MIXTO)
        if (cart.metodoPago == MetodoPago.mixto) ...[
          const SizedBox(height: 10),
          TextField(
            controller: _montoTarjetaCtrl,
            decoration: InputDecoration(
              labelText: 'Monto con tarjeta',
              prefixText: '\$ ',
              border: const OutlineInputBorder(),
              isDense: true,
              contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              suffixText: _montoTarjeta > 0
                  ? 'Efectivo: \$${formatPrice(_montoEfectivo(restante))}'
                  : null,
              suffixStyle: TextStyle(color: theme.hintColor, fontSize: 12),
            ),
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[\d.,]'))],
          ),
          if (_montoTarjeta > 0) ...[
            const SizedBox(height: 6),
            _InfoRow(
              label: 'Monto tarjeta:',
              value: '\$${formatPrice(_montoTarjeta)}',
              color: Colors.blue.shade700,
            ),
            _InfoRow(
              label: 'Monto efectivo:',
              value: '\$${formatPrice(_montoEfectivo(restante))}',
              color: theme.colorScheme.onSurface,
            ),
          ],
        ],

        // Campo billete (EFECTIVO y MIXTO)
        if (cart.metodoPago != MetodoPago.tarjeta) ...[
          const SizedBox(height: 10),
          TextField(
            controller: _billeteCtrl,
            decoration: InputDecoration(
              labelText: 'Cliente paga con',
              prefixText: '\$ ',
              border: const OutlineInputBorder(),
              isDense: true,
              contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              hintText: 'Ingresa el billete',
            ),
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[\d.,]'))],
          ),
          if (billete > 0) ...[
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: cambioValido ? Colors.green.shade50 : Colors.red.shade50,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(
                  color: cambioValido ? Colors.green.shade200 : Colors.red.shade200,
                ),
              ),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    cambioValido ? 'Cambio:' : 'Falta:',
                    style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600),
                  ),
                  Text(
                    '\$${formatPrice(cambio.abs())}',
                    style: theme.textTheme.titleMedium?.copyWith(
                      color: cambioValido ? Colors.green.shade700 : Colors.red.shade700,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
        ],

        const SizedBox(height: 8),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text('Artículos:', style: theme.textTheme.bodyMedium),
            Text('${cart.items.length}', style: theme.textTheme.bodyMedium),
          ],
        ),
      ],
    );
  }
}

// ── Web cart item ─────────────────────────────────────────────────────────────

class _WebCartItem extends StatelessWidget {
  final dynamic item;
  final CartProvider cart;
  final ThemeData theme;

  const _WebCartItem({required this.item, required this.cart, required this.theme});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
      decoration: BoxDecoration(
        border: Border(bottom: BorderSide(color: theme.dividerColor, width: 0.5)),
      ),
      child: Row(
        children: [
          ZapatoImage(imageUrl: item.zapato.foto, height: 56, width: 56, borderRadius: 8),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(item.zapato.nombre, style: theme.textTheme.titleSmall),
                Text(item.zapato.modelo,
                    style: theme.textTheme.bodySmall?.copyWith(color: theme.hintColor)),
                if (item.colorNombre != null || item.talla != null)
                  Text(
                    [
                      if (item.colorNombre != null) item.colorNombre!,
                      if (item.talla != null) 'T${item.talla! % 1 == 0 ? item.talla!.toInt() : item.talla}',
                    ].join(' · '),
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.primary,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
              ],
            ),
          ),
          Text('\$${formatPrice(item.precioUnitario)}',
              style: theme.textTheme.bodyMedium?.copyWith(color: Colors.blue.shade700)),
          const SizedBox(width: 16),
          Row(
            children: [
              IconButton(
                  icon: const Icon(Icons.remove_circle_outline, size: 20),
                  onPressed: () => cart.updateQuantity(item.key, item.cantidad - 1)),
              SizedBox(
                  width: 32,
                  child: Text('${item.cantidad}',
                      textAlign: TextAlign.center, style: theme.textTheme.titleSmall)),
              IconButton(
                  icon: const Icon(Icons.add_circle_outline, size: 20),
                  onPressed: () => cart.updateQuantity(item.key, item.cantidad + 1)),
            ],
          ),
          Text('\$${formatPrice(item.precioUnitario * item.cantidad)}',
              style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.bold),
              textAlign: TextAlign.end),
          const SizedBox(width: 8),
          IconButton(
              icon: const Icon(Icons.delete_outline, color: Colors.red, size: 18),
              onPressed: () => cart.removeItem(item.key)),
        ],
      ),
    );
  }
}

// ── Mobile bottom bar ─────────────────────────────────────────────────────────

// ── Helpers ───────────────────────────────────────────────────────────────────

class _InfoRow extends StatelessWidget {
  final String label;
  final String value;
  final Color color;

  const _InfoRow({required this.label, required this.value, required this.color});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: theme.textTheme.bodySmall?.copyWith(color: theme.hintColor)),
          Text(value, style: theme.textTheme.bodySmall?.copyWith(color: color, fontWeight: FontWeight.w600)),
        ],
      ),
    );
  }
}

String _tipoPrecioLabel(TipoPrecio tipo) {
  switch (tipo) {
    case TipoPrecio.publico: return 'PÚBLICO';
    case TipoPrecio.mayorista: return 'MAYORISTA';
    case TipoPrecio.inversionista: return 'INVERSIONISTA';
  }
}
