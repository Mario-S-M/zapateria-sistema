import 'package:barcode_scan2/barcode_scan2.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:zapateria_flutter/models/cupon_models.dart';
import 'package:zapateria_flutter/providers/cart_provider.dart';
import 'package:zapateria_flutter/providers/navegacion_provider.dart';
import 'package:zapateria_flutter/services/cupon_service.dart';
import 'package:zapateria_flutter/utils/price_utils.dart';
import 'package:zapateria_flutter/services/zapato_service.dart';
import 'package:zapateria_flutter/utils/error_utils.dart';

/// Escanea (o recibe de un lector / escrito a mano) un código de barras y lleva a la lista de
/// Zapatos con ese calzado ya buscado, para ver sus precios por talla y agregarlo desde ahí.
class ScannerScreen extends StatefulWidget {
  const ScannerScreen({super.key});

  @override
  State<ScannerScreen> createState() => _ScannerScreenState();
}

class _ScannerScreenState extends State<ScannerScreen> {
  final TextEditingController _manual = TextEditingController();
  bool _isProcessing = false;
  String? _lastCode;

  @override
  void dispose() {
    _manual.dispose();
    super.dispose();
  }

  Future<void> _scan() async {
    if (_isProcessing) return;

    ScanResult result;
    try {
      result = await BarcodeScanner.scan(
        options: const ScanOptions(
          restrictFormat: [],
          useCamera: -1,
          autoEnableFlash: false,
          android: AndroidOptions(aspectTolerance: 0.00, useAutoFocus: true),
        ),
      );
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error al abrir escáner: $e')),
        );
      }
      return;
    }

    if (result.type == ResultType.Cancelled) return;
    if (result.type == ResultType.Error || result.rawContent.isEmpty) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(const SnackBar(content: Text('No se pudo leer el código')));
      }
      return;
    }
    await _procesar(result.rawContent);
  }

  Future<void> _procesar(String codigo) async {
    final code = codigo.trim();
    if (code.isEmpty || _isProcessing) return;
    setState(() {
      _isProcessing = true;
      _lastCode = code;
    });

    // Un código «CUP-…» es un cupón de saldo a favor, no un calzado.
    if (esCodigoCupon(code)) {
      try {
        final cupon = await cuponService.buscar(code);
        if (!mounted) return;
        _manual.clear();
        await _mostrarCupon(cupon);
      } catch (e) {
        if (mounted) {
          final msg = e.toString().replaceFirst('Exception: ', '');
          ScaffoldMessenger.of(context)
              .showSnackBar(SnackBar(content: Text(msg), duration: const Duration(seconds: 4)));
        }
      } finally {
        if (mounted) setState(() => _isProcessing = false);
      }
      return;
    }

    try {
      final resultado = await zapatoService.escanear(code);
      if (!mounted) return;
      _manual.clear();
      final z = resultado.zapato;
      // Lleva a Zapatos con el calzado ya buscado: ahí se ven los precios por talla y se agrega.
      context.read<NavegacionProvider>().irAZapato(
            codigoBarras: z.codigoBarras,
            talla: resultado.tallaDetectada,
          );
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Mostrando ${z.nombre} · ${z.modelo}')),
      );
    } catch (e) {
      if (mounted) {
        final msg = e.toString().contains('SocketException') || e.toString().contains('Connection')
            ? 'Error de red: verifica que el servidor esté encendido'
            : 'Zapato no encontrado: $code';
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(msg == 'Zapato no encontrado: $code' ? msg : friendlyError(e)), duration: const Duration(seconds: 4)),
        );
      }
    } finally {
      if (mounted) setState(() => _isProcessing = false);
    }
  }

  /// Hoja inferior con los datos del cupón y, si se puede usar, «Aplicar al carrito».
  Future<void> _mostrarCupon(CuponModel cupon) {
    return showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      builder: (ctx) {
        final theme = Theme.of(ctx);
        final motivo = cupon.motivoNoAplicable;
        final vence = cupon.vence;
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(24, 4, 24, 20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Cupón ${cupon.codigo}', style: theme.textTheme.titleLarge),
                const SizedBox(height: 12),
                Text('Cliente: ${cupon.clienteNombre}', style: theme.textTheme.bodyLarge),
                const SizedBox(height: 4),
                Text('Saldo: \$${formatPrice(cupon.saldo)}',
                    style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
                if (vence != null) ...[
                  const SizedBox(height: 4),
                  Text('Vigente hasta: ${vence.day.toString().padLeft(2, '0')}/'
                      '${vence.month.toString().padLeft(2, '0')}/${vence.year}'),
                ],
                const SizedBox(height: 16),
                if (motivo != null)
                  Text(motivo,
                      style: theme.textTheme.bodyLarge
                          ?.copyWith(color: Colors.red.shade700, fontWeight: FontWeight.w600))
                else
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton.icon(
                      icon: const Icon(Icons.shopping_cart_checkout),
                      label: const Text('Aplicar al carrito'),
                      onPressed: () {
                        final cart = context.read<CartProvider>();
                        cart.aplicarCupon(cupon);
                        Navigator.pop(ctx);
                        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
                          content: Text(cart.items.isEmpty
                              ? 'Cupón aplicado. Agrega calzado al carrito para usarlo'
                              : 'Cupón aplicado: -\$${formatPrice(cart.montoCupon)}'),
                        ));
                      },
                    ),
                  ),
              ],
            ),
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Escáner de código de barras')),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(Icons.qr_code_scanner, size: 96, color: theme.colorScheme.primary.withValues(alpha: 0.7)),
                const SizedBox(height: 20),
                Text(
                  _isProcessing
                      ? 'Buscando zapato...'
                      : _lastCode != null
                          ? 'Último código: $_lastCode'
                          : 'Escanea el código de la caja o del zapato',
                  style: theme.textTheme.bodyLarge,
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 24),
                if (!kIsWeb)
                  SizedBox(
                    width: double.infinity,
                    child: _isProcessing
                        ? const Center(child: CircularProgressIndicator())
                        : FilledButton.icon(
                            onPressed: _scan,
                            icon: const Icon(Icons.camera_alt),
                            label: const Text('Escanear código'),
                            style: FilledButton.styleFrom(
                              padding: const EdgeInsets.symmetric(vertical: 16),
                              textStyle: const TextStyle(fontSize: 17),
                            ),
                          ),
                  ),
                if (!kIsWeb) const SizedBox(height: 20),
                // Para un lector USB o Bluetooth (escribe el código y da Enter) o para teclearlo.
                TextField(
                  controller: _manual,
                  enabled: !_isProcessing,
                  autofocus: kIsWeb,
                  textInputAction: TextInputAction.search,
                  decoration: InputDecoration(
                    labelText: 'Código de barras',
                    hintText: 'Escríbelo o pásalo con el lector',
                    prefixIcon: const Icon(Icons.keyboard_outlined),
                    suffixIcon: IconButton(
                      icon: const Icon(Icons.search),
                      tooltip: 'Buscar',
                      onPressed: _isProcessing ? null : () => _procesar(_manual.text),
                    ),
                  ),
                  onSubmitted: _procesar,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
