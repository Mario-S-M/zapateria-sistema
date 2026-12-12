import 'dart:async';
import 'dart:io' show Platform;
import 'dart:typed_data';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter_bluetooth_serial_plus/flutter_bluetooth_serial_plus.dart';
import 'package:intl/intl.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:zapateria_flutter/config/business_config.dart';
import 'package:zapateria_flutter/models/ticket_data.dart';
import 'package:zapateria_flutter/utils/price_utils.dart';
import 'esc_pos.dart';
import 'etiqueta_bytes.dart';
import 'ticket_render.dart';
import 'web_print_service.dart' if (dart.library.io) 'web_print_service_stub.dart';
import 'package:zapateria_flutter/utils/phone_utils.dart';

/// Lo que se manda a la impresora: el ticket de venta o las etiquetas de un calzado.
class PrintJob {
  final String titulo;
  final String exito;
  final Future<List<int>> Function() bytes;
  const PrintJob({required this.titulo, required this.exito, required this.bytes});
}

class TicketPrintService {
  TicketPrintService._();

  static const _prefAddress = 'lastPrinterAddress';
  static const _prefName = 'lastPrinterName';

  static Future<void> _savePrinter(BluetoothDevice device) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_prefAddress, device.address);
    await prefs.setString(_prefName, device.name ?? '');
  }

  static Future<({String address, String name})?> _loadSavedPrinter() async {
    final prefs = await SharedPreferences.getInstance();
    final address = prefs.getString(_prefAddress);
    final name = prefs.getString(_prefName);
    if (address == null || address.isEmpty) return null;
    return (address: address, name: name ?? address);
  }

  static Future<void> showPrinterPicker(
      BuildContext context, TicketData ticket) async {
    if (kIsWeb) {
      await WebPrintService.printTicketWeb(ticket);
      return;
    }
    await _mostrar(context, _jobTicket(ticket));
  }

  static PrintJob _jobTicket(TicketData ticket) => PrintJob(
        titulo: 'Imprimir ticket',
        exito: 'Ticket impreso correctamente',
        bytes: () => _bytesTicket(ticket),
      );

  /// Imprime [copias] etiquetas del calzado (producto, modelo y código de barras), sin precio.
  /// En el celular va por Bluetooth igual que el ticket; con una impresora guardada imprime directo.
  static Future<void> imprimirEtiquetas(
    BuildContext context, {
    required String nombre,
    required String modelo,
    required String codigo,
    int copias = 1,
  }) async {
    if (kIsWeb) {
      WebPrintService.printEtiquetasWeb(
          nombre: nombre, modelo: modelo, codigo: codigo, copias: copias);
      return;
    }
    final job = PrintJob(
      titulo: copias == 1 ? 'Imprimir etiqueta' : 'Imprimir $copias etiquetas',
      exito: copias == 1 ? 'Etiqueta impresa correctamente' : '$copias etiquetas impresas',
      bytes: () async => EtiquetaBytes.build(
          nombre: nombre, modelo: modelo, codigo: codigo, copias: copias),
    );
    await _mostrar(context, job, directo: true);
  }

  static Future<void> _mostrar(BuildContext context, PrintJob job,
      {bool directo = false}) async {

    if (!await _asegurarPermisos(context)) return;

    if (!context.mounted) return;

    // Si el Bluetooth está apagado, Android pide encenderlo con un diálogo.
    var isEnabled = await FlutterBluetoothSerial.instance.isEnabled;
    if (isEnabled != true) {
      isEnabled = await FlutterBluetoothSerial.instance.requestEnable();
    }
    if (isEnabled != true) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Activa Bluetooth para imprimir')),
        );
      }
      return;
    }

    if (!context.mounted) return;

    if (Platform.isAndroid) {
      final loc = await Permission.locationWhenInUse.status;
      final locSv = await Permission.location.status;
      if (!loc.isGranted && !locSv.isGranted) {
        if (context.mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
                content: Text(
                    'Activa Ubicación en ajustes para encontrar impresoras Bluetooth')),
          );
        }
        return;
      }
    }

    if (!context.mounted) return;

    final saved = await _loadSavedPrinter();
    if (!context.mounted) return;

    if (directo && saved != null) {
      final device = BluetoothDevice(address: saved.address, name: saved.name);
      try {
        await _printBytes(device, job);
        if (context.mounted) {
          ScaffoldMessenger.of(context).showSnackBar(SnackBar(
              content: Text(job.exito), backgroundColor: Colors.green));
        }
        return;
      } catch (e) {
        if (!context.mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('No se pudo conectar con ${saved.name}: $e')),
        );
        await showModalBottomSheet(
          context: context,
          isScrollControlled: true,
          shape: const RoundedRectangleBorder(
              borderRadius: BorderRadius.vertical(top: Radius.circular(16))),
          builder: (ctx) => _PrinterPickerSheet(job: job),
        );
        return;
      }
    }

    if (saved != null) {
      await showModalBottomSheet(
        context: context,
        isScrollControlled: true,
        shape: const RoundedRectangleBorder(
            borderRadius: BorderRadius.vertical(top: Radius.circular(16))),
        builder: (ctx) => _QuickPrintSheet(
          job: job,
          printerAddress: saved.address,
          printerName: saved.name,
        ),
      );
    } else {
      await showModalBottomSheet(
        context: context,
        isScrollControlled: true,
        shape: const RoundedRectangleBorder(
            borderRadius: BorderRadius.vertical(top: Radius.circular(16))),
        builder: (ctx) => _PrinterPickerSheet(job: job),
      );
    }
  }

  /// Permisos que Android exige para buscar impresoras y conectarse.
  /// En Android 12+ son escaneo y conexión Bluetooth (más ubicación, porque el
  /// manifest no declara neverForLocation); en versiones anteriores
  /// permission_handler da por concedidos los Bluetooth nuevos y solo cuenta la ubicación.
  static final _permisosAndroid = <Permission>[
    Permission.bluetoothScan,
    Permission.bluetoothConnect,
    Permission.locationWhenInUse,
  ];

  /// Pide los permisos; si Android ya no deja preguntar (denegados de forma
  /// permanente o revocados), explica y lleva a los ajustes de la app.
  static Future<bool> _asegurarPermisos(BuildContext context) async {
    if (kIsWeb) return false;

    final lista = Platform.isAndroid
        ? _permisosAndroid
        : Platform.isIOS
            ? [Permission.bluetooth]
            : <Permission>[];
    if (lista.isEmpty) return false;

    final statuses = await lista.request();
    bool ok(PermissionStatus s) => s.isGranted || s.isLimited;
    if (statuses.values.every(ok)) return true;

    if (!context.mounted) return false;
    final bloqueado = statuses.values
        .any((s) => s.isPermanentlyDenied || s.isRestricted);

    if (bloqueado) {
      final abrir = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Permisos de Bluetooth'),
          content: const Text(
              'Para imprimir, la app necesita los permisos "Dispositivos cercanos" '
              '(Bluetooth) y "Ubicación". Android ya no los puede pedir desde aquí: '
              'ábrelos en Ajustes → Permisos y actívalos.'),
          actions: [
            TextButton(
                onPressed: () => Navigator.pop(ctx, false),
                child: const Text('Cancelar')),
            FilledButton(
                onPressed: () => Navigator.pop(ctx, true),
                child: const Text('Abrir ajustes')),
          ],
        ),
      );
      if (abrir == true) await openAppSettings();
    } else if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
            content: Text('Sin permisos de Bluetooth y ubicación no se puede imprimir')),
      );
    }
    return false;
  }

  /// Ticket como imagen (logo + fondo de papel picado). El apartado saca dos: copia del
  /// cliente y copia del negocio, con corte entre ellas. Si el dibujo falla, imprime el
  /// ticket de solo texto de siempre.
  static Future<List<int>> _bytesTicket(TicketData ticket) async {
    try {
      final copias = ticket.esApartado
          ? [TicketCopia.cliente, TicketCopia.negocio]
          : [TicketCopia.cliente];
      final buf = <int>[];
      for (final c in copias) {
        final bmp = await TicketRender.dibujar(ticket, copia: c);
        buf
          ..addAll(EscPos.init80())
          ..addAll(EscPos.setAlign(EscPos.alignLeft))
          ..addAll(EscPos.rasterImage(bmp.bits, bmp.width, bmp.height))
          ..addAll(EscPos.feed(4))
          ..addAll(EscPos.cut());
      }
      return buf;
    } catch (_) {
      return _buildBytes(ticket);
    }
  }

  static List<int> _buildBytes(TicketData ticket) {
    final buf = <int>[];
    final dateStr =
        DateFormat('dd/MM/yyyy  HH:mm', 'es_MX').format(ticket.fecha);
    const sep = '================================';
    const dash = '--------------------------------';

    void addLine(String s, {int align = EscPos.alignLeft, bool bold = false}) {
      buf.addAll(EscPos.setAlign(align));
      buf.addAll(EscPos.setBold(bold));
      buf.addAll(EscPos.textLine(s));
    }

    // Header
    buf.addAll(EscPos.init80());
    addLine(sep, align: EscPos.alignCenter);
    addLine(ticket.esApartado ? 'TICKET DE APARTADO' : 'TICKET DE COMPRA',
        align: EscPos.alignCenter, bold: true);
    addLine(sep, align: EscPos.alignCenter);
    addLine(kBusinessName, align: EscPos.alignCenter, bold: true);
    addLine(kBusinessAddr1, align: EscPos.alignCenter);
    addLine(kBusinessAddr2, align: EscPos.alignCenter);
    addLine('RFC: $kBusinessRFC', align: EscPos.alignCenter);
    addLine('WhatsApp: $kBusinessWhatsApp', align: EscPos.alignCenter);
    addLine(sep, align: EscPos.alignCenter);

    // Folio + Fecha
    addLine('TICKET: ${ticket.folio}', align: EscPos.alignCenter);
    addLine('Fecha:  $dateStr', align: EscPos.alignCenter);
    if (ticket.clienteNombre != null && ticket.clienteNombre!.isNotEmpty) {
      addLine('Cliente: ${ticket.clienteNombre}', align: EscPos.alignCenter);
    }
    if (ticket.clienteTelefono != null && ticket.clienteTelefono!.isNotEmpty) {
      addLine('Tel: ${formatTelefono(ticket.clienteTelefono!)}', align: EscPos.alignCenter);
    }
    if (ticket.esApartado && ticket.vence != null) {
      addLine('VENCE: ${DateFormat('dd/MM/yyyy', 'es_MX').format(ticket.vence!)}',
          align: EscPos.alignCenter, bold: true);
      final ext = ticket.lineaExtension;
      if (ext != null) addLine(ext, align: EscPos.alignCenter);
    }
    addLine(dash);

    // Items
    for (final item in ticket.items) {
      final title = item.nombre.toUpperCase();
      final modelo = item.modelo.isNotEmpty ? '  mod. ${item.modelo}' : '';
      addLine('$title$modelo', bold: true);

      final colorTalla = [
        if (item.color != null) item.color!,
        if (item.talla != null)
          'T.${item.talla! % 1 == 0 ? item.talla!.toInt() : item.talla}',
      ].join('  ');
      if (colorTalla.isNotEmpty) addLine('  $colorTalla');

      final cantPrecio =
          '  ${item.cantidad} x \$${formatPrice(item.precioUnitario)}';
      final sub = '\$${formatPrice(item.subtotal)}';
      final spaces = 32 - cantPrecio.length - sub.length;
      addLine('$cantPrecio${' ' * (spaces > 0 ? spaces : 1)}$sub');
    }

    // Total
    addLine(dash);
    final totalStr = '\$${formatPrice(ticket.total)}';
    const totalLabel = 'TOTAL:';
    final totalSpaces = 32 - totalLabel.length - totalStr.length;
    addLine(
      '$totalLabel${' ' * (totalSpaces > 0 ? totalSpaces : 1)}$totalStr',
      bold: true,
    );

    if (ticket.esApartado) {
      // Histórico de abonos
      addLine(dash);
      addLine('ABONOS', bold: true);
      var n = 1;
      var abonado = 0.0;
      for (final a in ticket.abonos!) {
        abonado += a.monto;
        final f = DateFormat('dd/MM/yy HH:mm', 'es_MX').format(a.fecha);
        final left = '$n. $f';
        final right = '\$${formatPrice(a.monto)}';
        final gap = 32 - left.length - right.length;
        addLine('$left${' ' * (gap > 0 ? gap : 1)}$right');
        addLine('   ${a.metodoPago}');
        n++;
      }
      if (ticket.abonos!.isEmpty) addLine('  (sin abonos)');
      addLine(dash);
      void totalLine(String label, double v, {bool bold = false}) {
        final val = '\$${formatPrice(v)}';
        final gap = 32 - label.length - val.length;
        addLine('$label${' ' * (gap > 0 ? gap : 1)}$val', bold: bold);
      }
      totalLine('ABONADO:', abonado);
      totalLine('SALDO:', ticket.saldo ?? (ticket.total - abonado), bold: true);
      if (ticket.inversionistaNombre != null) {
        addLine('Cuenta: ${ticket.inversionistaNombre}');
      }
    } else {
      // Pago
      addLine(dash);
      addLine('Pago: ${ticket.metodoPago}');
      if (ticket.montoCupon != null && ticket.montoCupon! > 0) {
        final val = '-\$${formatPrice(ticket.montoCupon!)}';
        const label = '  Cupón:';
        final gap = 32 - label.length - val.length;
        addLine('$label${' ' * (gap > 0 ? gap : 1)}$val');
        if (ticket.cuponSaldoRestante != null && ticket.cuponSaldoRestante! > 0) {
          addLine('  Su saldo restante le llega');
          addLine('  por WhatsApp');
        }
      }
      if (ticket.montoTarjeta != null && ticket.montoTarjeta! > 0) {
        addLine('  Tarjeta:   \$${formatPrice(ticket.montoTarjeta!)}');
      }
      if (ticket.montoRecibido != null && ticket.montoRecibido! > 0) {
        addLine('  Recibido:  \$${formatPrice(ticket.montoRecibido!)}');
      }
      if (ticket.cambio != null && ticket.cambio! >= 0) {
        addLine('  Cambio:    \$${formatPrice(ticket.cambio!)}');
      }
      if (ticket.inversionistaNombre != null) {
        addLine('Cuenta: ${ticket.inversionistaNombre}');
      }
    }

    // Barcode
    addLine(sep, align: EscPos.alignCenter);
    buf.addAll(EscPos.setAlign(EscPos.alignCenter));
    buf.addAll(EscPos.barcode(ticket.folio));

    // Garantía
    addLine(sep, align: EscPos.alignCenter);
    for (final line in (ticket.esApartado ? kApartadoPolicy : kTicketPolicy)) {
      addLine(line, align: EscPos.alignCenter);
    }
    addLine(sep, align: EscPos.alignCenter);
    addLine(ticket.esApartado ? '  Gracias por su preferencia!  ' : '  Gracias por su compra!  ',
        align: EscPos.alignCenter, bold: true);
    addLine(sep, align: EscPos.alignCenter);
    addLine('* No es comprobante fiscal', align: EscPos.alignCenter);
    addLine('  ni documento legal.', align: EscPos.alignCenter);

    // Feed and cut
    buf.addAll(EscPos.feed(4));
    buf.addAll(EscPos.cut());

    return buf;
  }

  static Future<void> _printBytes(
      BluetoothDevice device, PrintJob job) async {
    final connection =
        await BluetoothConnection.toAddress(device.address);
    try {
      final bytes = Uint8List.fromList(await job.bytes());
      connection.output.add(bytes);
      // Un ticket con imagen pesa decenas de KB: espera a que salga todo antes de cerrar.
      await connection.output.allSent.timeout(
        Duration(seconds: 10 + bytes.length ~/ 8000),
        onTimeout: () {},
      );
      if (bytes.length > 20000) await Future<void>.delayed(const Duration(seconds: 2));
    } finally {
      try {
        await connection.close().timeout(const Duration(seconds: 2));
      } catch (_) {}
    }
  }
}

class _PrinterPickerSheet extends StatefulWidget {
  final PrintJob job;
  const _PrinterPickerSheet({required this.job});

  @override
  State<_PrinterPickerSheet> createState() => _PrinterPickerSheetState();
}

class _PrinterPickerSheetState extends State<_PrinterPickerSheet> {
  final List<BluetoothDevice> _devices = [];
  String? _printingId;
  bool _scanning = true;
  StreamSubscription<BluetoothDiscoveryResult>? _discoverySub;

  @override
  void initState() {
    super.initState();
    _startDiscovery();
  }

  void _startDiscovery() async {
    try {
      final bonded = await FlutterBluetoothSerial.instance.getBondedDevices();
      if (mounted) {
        setState(() {
          for (final d in bonded) {
            if (d.name != null &&
                !_devices.any((x) => x.address == d.address)) {
              _devices.add(d);
            }
          }
        });
      }
    } catch (_) {
      // Ignore errors loading bonded devices
    }

    _discoverySub = FlutterBluetoothSerial.instance
        .startDiscovery()
        .listen((r) {
      if (!mounted) return;
      final d = r.device;
      if (d.name != null &&
          !_devices.any((x) => x.address == d.address)) {
        setState(() => _devices.add(d));
      }
    }, onError: (e) {
      if (mounted) setState(() => _scanning = false);
    }, onDone: () {
      if (mounted) setState(() => _scanning = false);
    });

    Future.delayed(const Duration(seconds: 6), () {
      FlutterBluetoothSerial.instance.cancelDiscovery();
    });
  }

  @override
  void dispose() {
    _discoverySub?.cancel();
    FlutterBluetoothSerial.instance.cancelDiscovery();
    super.dispose();
  }

  Future<void> _selectDevice(BluetoothDevice device) async {
    setState(() => _printingId = device.address);
    try {
      await TicketPrintService._printBytes(device, widget.job);
      await TicketPrintService._savePrinter(device);
      if (mounted) {
        Navigator.pop(context);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
              content: Text(widget.job.exito),
              backgroundColor: Colors.green),
        );
      }
    } catch (e) {
      if (mounted) {
        setState(() => _printingId = null);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error al imprimir: $e')),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SafeArea(
      child: SizedBox(
        height: MediaQuery.of(context).size.height * 0.55,
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 4),
              child: Row(
                children: [
                  const Icon(Icons.print, size: 20),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text('Selecciona impresora',
                        style: theme.textTheme.titleMedium),
                  ),
                  if (_scanning)
                    const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    ),
                ],
              ),
            ),
            const Divider(),
            Expanded(
              child: _devices.isEmpty
                  ? Center(
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(Icons.bluetooth_searching,
                              size: 48, color: theme.disabledColor),
                          const SizedBox(height: 12),
                          Text(
                            _scanning
                                ? 'Buscando impresoras...'
                                : 'No se encontraron dispositivos',
                            style: theme.textTheme.bodyMedium
                                ?.copyWith(color: theme.hintColor),
                          ),
                        ],
                      ),
                    )
                  : ListView.builder(
                      itemCount: _devices.length,
                      itemBuilder: (ctx, i) {
                        final dev = _devices[i];
                        final isPrinting = _printingId == dev.address;
                        return ListTile(
                          leading: const Icon(Icons.print),
                          title: Text(dev.name ?? 'Dispositivo desconocido'),
                          subtitle: Text(dev.address,
                              style: theme.textTheme.bodySmall),
                          trailing: isPrinting
                              ? const SizedBox(
                                  width: 20,
                                  height: 20,
                                  child:
                                      CircularProgressIndicator(strokeWidth: 2),
                                )
                              : const Icon(Icons.chevron_right),
                          onTap: _printingId != null
                              ? null
                              : () => _selectDevice(dev),
                        );
                      },
                    ),
            ),
          ],
        ),
      ),
    );
  }
}

// ── Quick print sheet (impresora favorita guardada) ───────────────────────────

class _QuickPrintSheet extends StatefulWidget {
  final PrintJob job;
  final String printerAddress;
  final String printerName;

  const _QuickPrintSheet({
    required this.job,
    required this.printerAddress,
    required this.printerName,
  });

  @override
  State<_QuickPrintSheet> createState() => _QuickPrintSheetState();
}

class _QuickPrintSheetState extends State<_QuickPrintSheet> {
  bool _printing = false;

  Future<void> _printNow() async {
    setState(() => _printing = true);
    final device = BluetoothDevice(
      address: widget.printerAddress,
      name: widget.printerName,
    );
    try {
      await TicketPrintService._printBytes(device, widget.job);
      if (mounted) {
        Navigator.pop(context);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
              content: Text(widget.job.exito),
              backgroundColor: Colors.green),
        );
      }
    } catch (e) {
      if (mounted) {
        setState(() => _printing = false);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('No se pudo conectar: $e')),
        );
        // Si falla, abre el picker completo para que elija otra
        Navigator.pop(context);
        await showModalBottomSheet(
          context: context,
          isScrollControlled: true,
          shape: const RoundedRectangleBorder(
              borderRadius: BorderRadius.vertical(top: Radius.circular(16))),
          builder: (ctx) => _PrinterPickerSheet(job: widget.job),
        );
      }
    }
  }

  Future<void> _changePrinter() async {
    Navigator.pop(context);
    await showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(16))),
      builder: (ctx) => _PrinterPickerSheet(job: widget.job),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              children: [
                const Icon(Icons.print, size: 22),
                const SizedBox(width: 8),
                Text(widget.job.titulo, style: theme.textTheme.titleMedium),
              ],
            ),
            const SizedBox(height: 20),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton.icon(
                icon: _printing
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(
                            strokeWidth: 2, color: Colors.white),
                      )
                    : const Icon(Icons.print),
                label: Text(
                  _printing ? 'Imprimiendo...' : 'Imprimir con ${widget.printerName}',
                  style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
                ),
                style: ElevatedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(vertical: 14)),
                onPressed: _printing ? null : _printNow,
              ),
            ),
            const SizedBox(height: 12),
            TextButton.icon(
              icon: const Icon(Icons.swap_horiz, size: 18),
              label: const Text('Cambiar impresora'),
              onPressed: _printing ? null : _changePrinter,
            ),
          ],
        ),
      ),
    );
  }
}
