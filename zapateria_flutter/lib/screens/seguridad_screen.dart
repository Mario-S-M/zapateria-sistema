import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';
import 'package:zapateria_flutter/components/neo_style.dart';
import 'package:zapateria_flutter/providers/auth_provider.dart';
import 'package:zapateria_flutter/screens/cambiar_clave_screen.dart';
import 'package:zapateria_flutter/screens/cuentas_tab.dart';
import 'package:zapateria_flutter/services/auth_service.dart';
import 'package:zapateria_flutter/services/huella.dart';
import 'package:zapateria_flutter/utils/error_utils.dart';
import 'package:zapateria_flutter/utils/pedir_clave.dart';

/// Sesión de este equipo y, con la clave del dueño, historial y dispositivos.
class SeguridadScreen extends StatelessWidget {
  const SeguridadScreen({super.key});

  Future<void> _areaDueno(BuildContext context) async {
    final abierto = await pedirClave(context, titulo: 'Área del dueño', etiqueta: 'Clave del dueño', validar: authService.abrirDueno);
    if (abierto && context.mounted) {
      await Navigator.of(context).push(MaterialPageRoute(builder: (_) => const _DuenoScreen()));
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    return Scaffold(
      appBar: AppBar(title: const Text('Seguridad')),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 600),
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              NeoCard(
                padding: EdgeInsets.zero,
                margin: const EdgeInsets.only(bottom: 12),
                child: ListTile(
                  leading: const Icon(Icons.devices),
                  title: Text(auth.dispositivo?.nombre ?? 'Este dispositivo'),
                  subtitle: const Text('Sesión abierta'),
                ),
              ),
              if (auth.dispositivo?.personal ?? false)
                NeoCard(
                  padding: EdgeInsets.zero,
                  margin: const EdgeInsets.only(bottom: 12),
                  child: ListTile(
                    leading: const Icon(Icons.password),
                    title: const Text('Cambiar mi contraseña'),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () =>
                        Navigator.of(context).push(MaterialPageRoute(builder: (_) => const CambiarClaveScreen())),
                  ),
                ),
              const _BiometriaWebTarjeta(),
              NeoCard(
                padding: EdgeInsets.zero,
                child: ListTile(
                  leading: const Icon(Icons.history),
                  title: const Text('Área del dueño'),
                  subtitle: const Text('Cuentas, historial y dispositivos. Pide la clave del dueño.'),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => _areaDueno(context),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Activa Touch ID (o similar) para abrir y confirmar en este navegador.
class _BiometriaWebTarjeta extends StatefulWidget {
  const _BiometriaWebTarjeta();

  @override
  State<_BiometriaWebTarjeta> createState() => _BiometriaWebTarjetaState();
}

class _BiometriaWebTarjetaState extends State<_BiometriaWebTarjeta> {
  late final Future<bool> _posible = huella.sePuedeActivarEnWeb();

  Future<void> _cambiar(bool activar) async {
    // Quien lo cambia demuestra que conoce la contraseña.
    final ok = await pedirClave(context,
        titulo: activar ? 'Activar huella' : 'Quitar huella',
        etiqueta: 'Contraseña de la tienda',
        validar: authService.confirmar);
    if (!ok || !mounted) return;
    if (!activar) {
      huella.desactivarEnWeb();
    } else if (!await huella.activarEnWeb() && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('No se activó la huella')));
    }
    if (mounted) setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<bool>(
      future: _posible,
      builder: (_, s) => s.data != true
          ? const SizedBox.shrink()
          : NeoCard(
              padding: EdgeInsets.zero,
              margin: const EdgeInsets.only(bottom: 12),
              child: SwitchListTile(
                secondary: const Icon(Icons.fingerprint),
                title: const Text('Huella / Touch ID en este navegador'),
                subtitle: const Text('Para entrar y confirmar acciones delicadas'),
                value: huella.activadaEnWeb,
                onChanged: _cambiar,
              ),
            ),
    );
  }
}

class _DuenoScreen extends StatelessWidget {
  const _DuenoScreen();

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 3,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Área del dueño'),
          bottom: const TabBar(tabs: [Tab(text: 'Cuentas'), Tab(text: 'Historial'), Tab(text: 'Dispositivos')]),
        ),
        body: const Center(
          child: SizedBox(width: 800, child: TabBarView(children: [CuentasTab(), _Historial(), _Dispositivos()])),
        ),
      ),
    );
  }
}

const _recursos = <String?, String>{
  null: 'Todo',
  'venta': 'Ventas',
  'zapato': 'Zapatos',
  'inventario': 'Inventario',
  'apartado': 'Apartados',
  'publicación': 'Publicaciones',
  'sesión': 'Sesiones',
  'cuenta': 'Cuentas',
};

class _Historial extends StatefulWidget {
  const _Historial();

  @override
  State<_Historial> createState() => _HistorialState();
}

class _HistorialState extends State<_Historial> {
  final List<MovimientoModel> _items = [];
  String? _recurso;
  int _pagina = 0;
  int _total = 0;
  bool _cargando = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _cargar(reiniciar: true);
  }

  Future<void> _cargar({bool reiniciar = false}) async {
    if (_cargando) return;
    setState(() {
      _cargando = true;
      _error = null;
      if (reiniciar) {
        _items.clear();
        _pagina = 0;
      }
    });
    try {
      final r = await authService.movimientos(pagina: _pagina + 1, recurso: _recurso);
      _pagina++;
      _total = r.total;
      _items.addAll(r.items);
    } catch (e) {
      _error = friendlyError(e);
    }
    if (mounted) setState(() => _cargando = false);
  }

  void _detalle(MovimientoModel m) {
    const json = JsonEncoder.withIndent('  ');
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (_) => DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.8,
        builder: (_, scroll) => ListView(
          controller: scroll,
          padding: const EdgeInsets.all(16),
          children: [
            Text(m.resumen, style: Theme.of(context).textTheme.titleMedium),
            Text('${DateFormat('dd/MM/yyyy h:mm:ss a').format(m.fecha)} · ${m.dispositivo}'),
            for (final (titulo, dato) in [('Antes', m.antes), ('Después', m.despues), ('Datos enviados', m.datos)])
              if (dato != null) ...[
                const SizedBox(height: 16),
                Text(titulo, style: Theme.of(context).textTheme.titleSmall),
                SelectableText(json.convert(dato), style: const TextStyle(fontFamily: 'monospace', fontSize: 12)),
              ],
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Column(
      children: [
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
          child: Row(
            children: [
              for (final e in _recursos.entries)
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: Text(e.value),
                    selected: _recurso == e.key,
                    onSelected: (_) {
                      _recurso = e.key;
                      _cargar(reiniciar: true);
                    },
                  ),
                ),
            ],
          ),
        ),
        Expanded(
          child: ListView.builder(
            padding: const EdgeInsets.all(16),
            itemCount: _items.length + 1,
            itemBuilder: (_, i) {
              if (i == _items.length) {
                if (_cargando) return const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator()));
                if (_error != null) {
                  return Column(children: [Text(_error!), TextButton(onPressed: _cargar, child: const Text('Reintentar'))]);
                }
                if (_items.length < _total) return TextButton(onPressed: _cargar, child: const Text('Ver más'));
                return Padding(
                  padding: const EdgeInsets.all(16),
                  child: Center(child: Text(_items.isEmpty ? 'Sin movimientos' : 'No hay más movimientos')),
                );
              }
              final m = _items[i];
              return NeoCard(
                padding: EdgeInsets.zero,
                margin: const EdgeInsets.only(bottom: 8),
                child: ListTile(
                  leading: Icon(
                    m.ok ? Icons.check_circle_outline : Icons.error_outline,
                    color: m.ok ? Colors.green : theme.colorScheme.error,
                  ),
                  title: Text(m.resumen),
                  subtitle: Text('${DateFormat('dd/MM h:mm a').format(m.fecha)} · ${m.dispositivo}'),
                  onTap: () => _detalle(m),
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}

class _Dispositivos extends StatefulWidget {
  const _Dispositivos();

  @override
  State<_Dispositivos> createState() => _DispositivosState();
}

class _DispositivosState extends State<_Dispositivos> {
  List<DispositivoModel>? _lista;
  String? _error;

  @override
  void initState() {
    super.initState();
    _cargar();
  }

  Future<void> _cargar() async {
    try {
      _lista = await authService.dispositivos();
      _error = null;
    } catch (e) {
      _error = friendlyError(e);
    }
    if (mounted) setState(() {});
  }

  Future<void> _hacer(Future<void> Function() accion) async {
    try {
      await accion();
      await _cargar();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(friendlyError(e))));
    }
  }

  Future<void> _quitar(DispositivoModel d) async {
    final si = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Quitar dispositivo'),
        content: Text('"${d.nombre}" tendrá que volver a iniciar sesión y se le pedirá código.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          ElevatedButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Quitar')),
        ],
      ),
    );
    if (si == true) await _hacer(() => authService.revocar(d.id));
  }

  Future<void> _conector() => _hacer(() async {
        final token = await authService.crearConector('Conector Claude');
        if (!mounted) return;
        await showDialog<void>(
          context: context,
          builder: (ctx) => AlertDialog(
            title: const Text('Acceso del conector'),
            content: const Text('Se muestra una sola vez. Cópialo y pégalo en la configuración del conector (ZAPATERIA_API_TOKEN).'),
            actions: [
              TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cerrar')),
              ElevatedButton(
                onPressed: () async {
                  await Clipboard.setData(ClipboardData(text: token));
                  if (ctx.mounted) Navigator.pop(ctx);
                },
                child: const Text('Copiar'),
              ),
            ],
          ),
        );
      });

  @override
  Widget build(BuildContext context) {
    if (_error != null) return Center(child: Text(_error!));
    final lista = _lista;
    if (lista == null) return const Center(child: CircularProgressIndicator());
    final actual = context.read<AuthProvider>().dispositivo?.id;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        for (final d in lista)
          NeoCard(
            padding: EdgeInsets.zero,
            margin: const EdgeInsets.only(bottom: 8),
            child: ListTile(
              leading: Icon(d.plataforma == 'web' ? Icons.computer : d.plataforma == 'conector' ? Icons.smart_toy : Icons.smartphone),
              title: Text(d.id == actual ? '${d.nombre} (este)' : d.nombre),
              subtitle: Text([
                if (d.ultimoUso != null) 'Último uso ${DateFormat('dd/MM h:mm a').format(d.ultimoUso!)}',
                if (!d.activo) 'Sesión cerrada, entra sin código',
              ].join(' · ')),
              trailing: d.id == actual
                  ? null
                  : IconButton(tooltip: 'Quitar', icon: const Icon(Icons.logout), onPressed: () => _quitar(d)),
            ),
          ),
        const SizedBox(height: 8),
        OutlinedButton.icon(
          onPressed: () => _hacer(() async {
            await authService.enviarResumen();
            if (mounted) {
              ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Resumen de hoy enviado a tu correo')));
            }
          }),
          icon: const Icon(Icons.summarize_outlined),
          label: const Text('Enviarme el resumen de hoy'),
        ),
        const SizedBox(height: 8),
        OutlinedButton.icon(onPressed: _conector, icon: const Icon(Icons.key), label: const Text('Crear acceso para el conector')),
      ],
    );
  }
}
