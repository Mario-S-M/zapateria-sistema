import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:zapateria_flutter/models/models.dart';
import 'package:zapateria_flutter/utils/apartado_reglas.dart';
import 'package:zapateria_flutter/utils/phone_utils.dart';
import 'package:zapateria_flutter/utils/price_utils.dart';

class NuevoApartadoData {
  final String clienteNombre;
  final String? clienteTelefono;
  final double abono;
  final MetodoAbono metodo;

  NuevoApartadoData({
    required this.clienteNombre,
    this.clienteTelefono,
    required this.abono,
    required this.metodo,
  });
}

class AbonoData {
  final double monto;
  final MetodoAbono metodo;
  AbonoData(this.monto, this.metodo);
}

Future<NuevoApartadoData?> showNuevoApartadoDialog(BuildContext context, {required double total}) {
  return showDialog<NuevoApartadoData>(
    context: context,
    builder: (_) => Dialog(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 480),
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: _ApartadoForm(total: total),
        ),
      ),
    ),
  );
}

/// [extendido]: el apartado ya usó su única extensión de una semana.
Future<AbonoData?> showAbonoDialog(BuildContext context,
    {required double saldo, bool extendido = false}) {
  return showDialog<AbonoData>(
    context: context,
    builder: (_) => Dialog(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 480),
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: _ApartadoForm(total: saldo, soloAbono: true, extendido: extendido),
        ),
      ),
    ),
  );
}

/// Formulario compartido: datos del cliente + abono (o solo abono).
class _ApartadoForm extends StatefulWidget {
  final double total; // total del apartado, o saldo si [soloAbono]
  final bool soloAbono;
  final bool extendido;
  const _ApartadoForm({required this.total, this.soloAbono = false, this.extendido = false});

  @override
  State<_ApartadoForm> createState() => _ApartadoFormState();
}

class _ApartadoFormState extends State<_ApartadoForm> {
  final _formKey = GlobalKey<FormState>();
  final _nombre = TextEditingController();
  final _telefono = TextEditingController();
  final _monto = TextEditingController();
  MetodoAbono _metodo = MetodoAbono.efectivo;

  /// Abono inicial capturado como porcentaje del total (solo apartado nuevo).
  bool _porcentaje = false;

  @override
  void dispose() {
    _nombre.dispose();
    _telefono.dispose();
    _monto.dispose();
    super.dispose();
  }

  double get _capturado => double.tryParse(_monto.text.replaceAll(',', '.')) ?? 0;

  /// Monto en pesos: lo capturado, o el porcentaje convertido (hacia arriba a centavos).
  double get _montoValue =>
      _porcentaje ? porcentajeAMonto(widget.total, _capturado) : _capturado;

  String? _validateMonto(String? v) {
    final m = double.tryParse((v ?? '').replaceAll(',', '.')) ?? 0;
    if (m <= 0) {
      return widget.soloAbono
          ? 'Ingresa el monto del abono'
          : (_porcentaje ? 'Ingresa el porcentaje del abono' : 'Ingresa el abono inicial');
    }
    if (_porcentaje && m > 100) return 'No puede ser más del 100%';
    final pesos = _porcentaje ? porcentajeAMonto(widget.total, m) : m;
    if (pesos > widget.total) {
      return widget.soloAbono
          ? 'Excede el saldo (\$${formatPrice(widget.total)})'
          : 'No puede ser mayor al total (\$${formatPrice(widget.total)})';
    }
    return null;
  }

  void _submit() {
    if (!_formKey.currentState!.validate()) return;
    if (widget.soloAbono) {
      Navigator.pop(context, AbonoData(_montoValue, _metodo));
    } else {
      final tel = soloDigitos(_telefono.text);
      Navigator.pop(
        context,
        NuevoApartadoData(
          clienteNombre: _nombre.text.trim(),
          clienteTelefono: tel,
          abono: _montoValue,
          metodo: _metodo,
        ),
      );
    }
  }

  /// Aviso en el abono de un apartado: cuánto abonar para extender el plazo.
  Widget _avisoExtension(ThemeData theme) {
    final texto = widget.extendido
        ? 'Ya usó su extensión; este es el último plazo'
        : 'Abona \$${formatPrice(montoParaExtender(widget.total))} o más y se extiende 1 semana (una sola vez)';
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(widget.extendido ? Icons.info_outline : Icons.event_repeat, size: 18),
          const SizedBox(width: 8),
          Expanded(child: Text(texto, style: theme.textTheme.bodyMedium)),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Form(
      key: _formKey,
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(widget.soloAbono ? 'Registrar abono' : 'Apartar',
                style: theme.textTheme.titleLarge),
            const SizedBox(height: 4),
            Text(
              widget.soloAbono
                  ? 'Saldo pendiente: \$${formatPrice(widget.total)}'
                  : 'Total del apartado: \$${formatPrice(widget.total)}',
              style: theme.textTheme.bodyMedium,
            ),
            const SizedBox(height: 16),
            if (!widget.soloAbono) ...[
              TextFormField(
                controller: _nombre,
                autofocus: true,
                textCapitalization: TextCapitalization.words,
                decoration: const InputDecoration(labelText: 'Nombre del cliente *'),
                validator: (v) =>
                    (v == null || v.trim().isEmpty) ? 'El nombre es obligatorio' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _telefono,
                keyboardType: TextInputType.phone,
                inputFormatters: [TelefonoInputFormatter()],
                decoration: const InputDecoration(
                  labelText: 'WhatsApp del cliente *',
                  hintText: '44-31-23-45-67',
                  helperText: 'Le avisamos por WhatsApp antes de que venza su apartado',
                ),
                validator: validateTelefonoObligatorio,
              ),
              const SizedBox(height: 12),
            ],
            if (widget.soloAbono) _avisoExtension(theme),
            if (!widget.soloAbono) ...[
              SegmentedButton<bool>(
                segments: const [
                  ButtonSegment(value: false, label: Text('\$ Pesos')),
                  ButtonSegment(value: true, label: Text('% Porcentaje')),
                ],
                selected: {_porcentaje},
                onSelectionChanged: (s) => setState(() => _porcentaje = s.first),
              ),
              const SizedBox(height: 12),
            ],
            TextFormField(
              controller: _monto,
              autofocus: widget.soloAbono,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9.,]'))],
              onChanged: (_) => setState(() {}),
              decoration: InputDecoration(
                labelText: widget.soloAbono
                    ? 'Monto del abono *'
                    : (_porcentaje ? 'Abono inicial (%) *' : 'Abono inicial *'),
                prefixText: _porcentaje ? null : '\$ ',
                suffixText: _porcentaje ? '%' : null,
              ),
              validator: _validateMonto,
            ),
            if (_porcentaje && _montoValue > 0)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Text('Equivale a \$${formatPrice(_montoValue)}',
                    style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w700)),
              ),
            const SizedBox(height: 12),
            SegmentedButton<MetodoAbono>(
              segments: const [
                ButtonSegment(
                    value: MetodoAbono.efectivo,
                    icon: Icon(Icons.payments_outlined),
                    label: Text('Efectivo')),
                ButtonSegment(
                    value: MetodoAbono.tarjeta,
                    icon: Icon(Icons.credit_card),
                    label: Text('Tarjeta')),
              ],
              selected: {_metodo},
              onSelectionChanged: (s) => setState(() => _metodo = s.first),
            ),
            const SizedBox(height: 20),
            Row(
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
                  child: ElevatedButton(
                    onPressed: _submit,
                    child: Text(widget.soloAbono ? 'Registrar abono' : 'Guardar apartado'),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
