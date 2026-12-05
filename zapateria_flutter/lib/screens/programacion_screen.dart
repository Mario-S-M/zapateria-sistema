import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:zapateria_flutter/services/api_client.dart';
import 'package:zapateria_flutter/utils/confirmar_accion.dart';
import 'package:zapateria_flutter/utils/error_utils.dart';

/// Publicación automática en la Página de Facebook e Instagram, un anuncio por turno.
class ProgramacionScreen extends StatefulWidget {
  const ProgramacionScreen({super.key});

  @override
  State<ProgramacionScreen> createState() => _ProgramacionScreenState();
}

class _ProgramacionScreenState extends State<ProgramacionScreen> {
  Map<String, dynamic>? _datos;
  bool _activa = false;
  bool _sinRevisar = true;
  final _horas = <int>{};
  bool _ocupado = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _cargar();
  }

  void _aplicar(Map<String, dynamic> d) {
    _datos = d;
    _activa = d['activa'] as bool;
    _sinRevisar = d['incluirSinRevisar'] as bool;
    _horas
      ..clear()
      ..addAll((d['horas'] as List).cast<int>());
    _error = null;
  }

  Future<void> _cargar() async {
    try {
      final r = await apiClient.dio.get('/programacion');
      if (mounted) setState(() => _aplicar(r.data as Map<String, dynamic>));
    } catch (e) {
      if (mounted) setState(() => _error = friendlyError(e));
    }
  }

  Future<void> _guardar() async {
    if (_activa && !await confirmarAccion(context, 'Activar publicación automática')) return;
    if (!mounted) return;
    setState(() => _ocupado = true);
    final mensajes = ScaffoldMessenger.of(context);
    try {
      final r = await apiClient.dio.put('/programacion', data: {
        'activa': _activa,
        'horas': _horas.toList()..sort(),
        'incluirSinRevisar': _sinRevisar,
      });
      if (mounted) setState(() => _aplicar(r.data as Map<String, dynamic>));
      mensajes.showSnackBar(SnackBar(content: Text(_activa ? 'Programación activada' : 'Programación apagada')));
    } catch (e) {
      mensajes.showSnackBar(SnackBar(content: Text(friendlyError(e))));
    }
    if (mounted) setState(() => _ocupado = false);
  }

  String _proximo(BuildContext context, String iso) {
    final f = DateTime.parse(iso).toLocal();
    final hoy = DateUtils.isSameDay(f, DateTime.now());
    return '${hoy ? 'hoy' : 'el ${f.day}/${f.month}'} a las ${TimeOfDay.fromDateTime(f).format(context)}';
  }

  @override
  Widget build(BuildContext context) {
    final d = _datos;
    return Scaffold(
      appBar: AppBar(title: const Text('Publicación programada')),
      body: Align(
        alignment: Alignment.topCenter,
        child: ConstrainedBox(
          constraints: BoxConstraints(maxWidth: kIsWeb ? 700 : double.infinity),
          child: d == null
              ? Center(child: _error == null ? const CircularProgressIndicator() : Text(_error!))
              : ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: const Text('Publicar automáticamente'),
                      subtitle: const Text('Página de Facebook e Instagram. Los grupos no se publican solos.'),
                      value: _activa,
                      onChanged: (v) => setState(() => _activa = v),
                    ),
                    const SizedBox(height: 8),
                    Text('Un anuncio a cada hora elegida (${_horas.length} al día)'),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        for (var h = 8; h <= 21; h++)
                          FilterChip(
                            label: Text('$h:00'),
                            selected: _horas.contains(h),
                            onSelected: (v) {
                              if (v && _horas.length >= 6) return;
                              setState(() => v ? _horas.add(h) : _horas.remove(h));
                            },
                          ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: const Text('Incluir borradores sin revisar'),
                      subtitle:
                          const Text('Salen sin que nadie lea el texto de la IA. Los que tienen aviso se quedan.'),
                      value: _sinRevisar,
                      onChanged: (v) => setState(() => _sinRevisar = v),
                    ),
                    const Divider(),
                    Text('En la fila: ${d['enCola']} · Detenidos para que los revises: ${d['retenidos']}'),
                    if (_horas.isNotEmpty) Text('Alcanza para ${((d['enCola'] as int) / _horas.length).ceil()} días'),
                    if (d['proximo'] != null) Text('Próxima publicación: ${_proximo(context, d['proximo'] as String)}'),
                    if ((d['siguientes'] as List).isNotEmpty) ...[
                      const SizedBox(height: 12),
                      const Text('Siguen:'),
                      for (final t in d['siguientes'] as List) Text('• $t'),
                    ],
                    const SizedBox(height: 16),
                    ElevatedButton(
                      onPressed: _ocupado || _horas.isEmpty ? null : _guardar,
                      child: const Text('Guardar'),
                    ),
                  ],
                ),
        ),
      ),
    );
  }
}
