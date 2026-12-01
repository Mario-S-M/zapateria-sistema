import 'package:barcode_widget/barcode_widget.dart';
import 'package:flutter/material.dart';
import 'package:zapateria_flutter/components/neo_style.dart';
import 'package:zapateria_flutter/models/models.dart';
import 'package:zapateria_flutter/services/etiqueta_bytes.dart';
import 'package:zapateria_flutter/services/ticket_print_service.dart';

/// Hoja "Etiqueta" de un calzado: vista previa de lo que se imprime (producto · modelo y
/// código de barras, sin precio), cuántas copias y el botón Imprimir.
Future<void> showEtiquetaSheet(BuildContext context, ZapatoModel zapato) {
  return showModalBottomSheet(
    context: context,
    isScrollControlled: true,
    constraints: const BoxConstraints(maxWidth: 480),
    builder: (_) => _EtiquetaSheet(zapato: zapato),
  );
}

class _EtiquetaSheet extends StatefulWidget {
  final ZapatoModel zapato;
  const _EtiquetaSheet({required this.zapato});

  @override
  State<_EtiquetaSheet> createState() => _EtiquetaSheetState();
}

class _EtiquetaSheetState extends State<_EtiquetaSheet> {
  static const int _maxCopias = 50;
  int _copias = 1;
  bool _imprimiendo = false;

  Future<void> _imprimir() async {
    final z = widget.zapato;
    setState(() => _imprimiendo = true);
    try {
      await TicketPrintService.imprimirEtiquetas(
        context,
        nombre: z.nombre,
        modelo: z.modelo,
        codigo: z.codigoBarras,
        copias: _copias,
      );
    } finally {
      if (mounted) setState(() => _imprimiendo = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final t = NeoTheme.of(context);
    final z = widget.zapato;
    final sinCodigo = z.codigoBarras.trim().isEmpty;

    return SafeArea(
      child: Padding(
        padding: EdgeInsets.fromLTRB(20, 16, 20, 20 + MediaQuery.of(context).viewInsets.bottom),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(children: [
              Icon(Icons.label_outline, color: t.accent),
              const SizedBox(width: 8),
              Text('Etiqueta', style: theme.textTheme.titleLarge),
            ]),
            const SizedBox(height: 14),
            // Vista previa de lo que sale impreso: producto · modelo y código de barras.
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 14),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: t.border),
              ),
              child: sinCodigo
                  ? Text('Este producto no tiene código de barras.',
                      textAlign: TextAlign.center,
                      style: theme.textTheme.bodyMedium?.copyWith(color: Colors.black87))
                  : Column(children: [
                      Text(
                        EtiquetaBytes.lineaProducto(z.nombre, z.modelo),
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                            color: Colors.black, fontWeight: FontWeight.w700, fontSize: 15),
                      ),
                      const SizedBox(height: 8),
                      BarcodeWidget(
                        barcode: Barcode.code128(),
                        data: z.codigoBarras,
                        height: 70,
                        color: Colors.black,
                        style: const TextStyle(color: Colors.black, fontSize: 12),
                        errorBuilder: (ctx, error) => Text('Código no válido',
                            style: theme.textTheme.bodySmall?.copyWith(color: Colors.red)),
                      ),
                    ]),
            ),
            const SizedBox(height: 16),
            Row(
              children: [
                Text('Copias', style: theme.textTheme.bodyLarge),
                const Spacer(),
                NeoIconButton(
                  icon: Icons.remove,
                  tooltip: 'Menos',
                  size: 40,
                  onTap: _copias > 1 ? () => setState(() => _copias--) : null,
                ),
                SizedBox(
                  width: 56,
                  child: Text('$_copias',
                      textAlign: TextAlign.center, style: theme.textTheme.titleLarge),
                ),
                NeoIconButton(
                  icon: Icons.add,
                  tooltip: 'Más',
                  size: 40,
                  onTap: _copias < _maxCopias ? () => setState(() => _copias++) : null,
                ),
              ],
            ),
            const SizedBox(height: 18),
            SizedBox(
              height: 48,
              child: ElevatedButton.icon(
                onPressed: (sinCodigo || _imprimiendo) ? null : _imprimir,
                icon: _imprimiendo
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                    : const Icon(Icons.print),
                label: Text(_copias == 1 ? 'Imprimir' : 'Imprimir $_copias etiquetas'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
