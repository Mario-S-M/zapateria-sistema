import 'dart:async';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:zapateria_flutter/components/neo_style.dart';
import 'package:zapateria_flutter/services/publicacion_service.dart';

const _verde = Color(0xFF1E8E5A);
const _ambar = Color(0xFFD98A00);
const _rojo = Color(0xFFC93B3B);
const _azul = Color(0xFF1E56B8);

/// Medidor de la cuota gratuita de IA: consumo de hoy, cuándo se renueva y los últimos 7 días.
class CuotaIaCard extends StatefulWidget {
  const CuotaIaCard({super.key});

  @override
  State<CuotaIaCard> createState() => _CuotaIaCardState();
}

class _CuotaIaCardState extends State<CuotaIaCard> {
  Timer? _reloj;

  @override
  void initState() {
    super.initState();
    publicacionService.refrescarCuota();
    // Actualiza la cuenta regresiva y, al renovarse, vuelve a consultar.
    _reloj = Timer.periodic(const Duration(minutes: 1), (_) {
      final c = publicacionService.cuota.value;
      if (c != null && DateTime.now().isAfter(c.reinicia)) publicacionService.refrescarCuota();
      if (mounted) setState(() {});
    });
  }

  @override
  void dispose() {
    _reloj?.cancel();
    super.dispose();
  }

  static String _falta(DateTime reinicia) {
    final d = reinicia.difference(DateTime.now());
    if (d.isNegative) return 'ya';
    final h = d.inHours;
    final m = d.inMinutes % 60;
    return h > 0 ? 'en $h h $m min' : 'en $m min';
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: Listenable.merge([publicacionService.cuota, publicacionService.cuotaError]),
      builder: (context, _) {
        final t = NeoTheme.of(context);
        final theme = Theme.of(context);
        final c = publicacionService.cuota.value;
        final error = publicacionService.cuotaError.value;
        if (c == null) {
          return NeoCard(
            margin: const EdgeInsets.only(bottom: 12),
            child: Row(children: [
              Expanded(child: Text(error ?? 'Consultando la cuota de IA…')),
              if (error != null)
                IconButton(tooltip: 'Reintentar', icon: const Icon(Icons.refresh), onPressed: publicacionService.refrescarCuota),
            ]),
          );
        }
        final uso = c.limite == 0 ? 1.0 : (c.usadas / c.limite).clamp(0.0, 1.0);
        final color = c.restantes == 0 || uso >= 0.85 ? _rojo : (uso >= 0.6 ? _ambar : _verde);
        final estado = c.restantes == 0 ? 'Agotada' : '${c.restantes} disponibles';
        return NeoCard(
          margin: const EdgeInsets.only(bottom: 12),
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  SizedBox(
                    width: 64,
                    height: 64,
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        CircularProgressIndicator(value: uso, strokeWidth: 7, color: color, backgroundColor: color.withOpacity(0.15)),
                        Center(child: Text('${(uso * 100).round()}%', style: TextStyle(fontWeight: FontWeight.w700, color: color))),
                      ],
                    ),
                  ),
                  const SizedBox(width: 16),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Cuota gratuita de IA', style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700)),
                        Text('$estado · ${c.usadas} de ${c.limite} usadas hoy', style: TextStyle(color: color, fontWeight: FontWeight.w600)),
                        Text(
                          'Se renueva ${_falta(c.reinicia)} (${DateFormat('h:mm a').format(c.reinicia)})',
                          style: theme.textTheme.bodySmall?.copyWith(color: t.muted),
                        ),
                      ],
                    ),
                  ),
                  IconButton(tooltip: 'Actualizar cuota', icon: const Icon(Icons.refresh), onPressed: publicacionService.refrescarCuota),
                ],
              ),
              const SizedBox(height: 12),
              _Respaldo(c.respaldo),
              const SizedBox(height: 12),
              Text('Anuncios generados desde la app, últimos 7 días', style: theme.textTheme.bodySmall?.copyWith(color: t.muted)),
              const SizedBox(height: 6),
              _Grafica(c),
              const SizedBox(height: 6),
              Row(children: [
                _leyenda(_verde, 'OpenRouter'),
                const SizedBox(width: 12),
                _leyenda(_azul, 'Tu Mac'),
                const SizedBox(width: 12),
                _leyenda(_rojo, 'Fallidos'),
              ]),
            ],
          ),
        );
      },
    );
  }

  Widget _leyenda(Color color, String texto) => Row(children: [
        Container(width: 10, height: 10, decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(2))),
        const SizedBox(width: 4),
        Text(texto, style: const TextStyle(fontSize: 11)),
      ]);
}

/// Estado del respaldo en la Mac.
class _Respaldo extends StatelessWidget {
  final String estado;
  const _Respaldo(this.estado);

  @override
  Widget build(BuildContext context) {
    final (icono, color, texto) = switch (estado) {
      'disponible' => (Icons.check_circle, _verde, 'Respaldo en tu Mac listo: se usa solo si se agota la cuota'),
      'apagado' => (Icons.power_off, _ambar, 'Respaldo en tu Mac sin respuesta (apagada, dormida o fuera de la red)'),
      _ => (Icons.info_outline, _ambar, 'Sin respaldo local configurado'),
    };
    return Row(children: [
      Icon(icono, size: 18, color: color),
      const SizedBox(width: 8),
      Expanded(child: Text(texto, style: Theme.of(context).textTheme.bodySmall)),
    ]);
  }
}

class _Grafica extends StatelessWidget {
  final CuotaIa cuota;
  const _Grafica(this.cuota);

  static int _total(int a, int b, int c) => a + b + c;
  static const _alto = 56.0;
  static const _dias = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

  @override
  Widget build(BuildContext context) {
    final t = NeoTheme.of(context);
    final maximo = cuota.historial.fold<int>(1, (m, d) => _total(d.generadas, d.locales, d.fallidas) > m ? _total(d.generadas, d.locales, d.fallidas) : m);
    return Row(
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        for (final d in cuota.historial)
          Expanded(
            child: Tooltip(
              message: '${DateFormat('dd/MM').format(d.fecha)}: ${d.generadas} con OpenRouter, ${d.locales} con tu Mac, ${d.fallidas} fallidos',
              child: Column(
                children: [
                  Text('${_total(d.generadas, d.locales, d.fallidas)}', style: TextStyle(fontSize: 10, color: t.muted)),
                  const SizedBox(height: 2),
                  SizedBox(
                    height: _alto,
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.end,
                      children: [
                        if (d.fallidas > 0) Container(width: 18, height: _alto * d.fallidas / maximo, color: _rojo),
                        if (d.locales > 0) Container(width: 18, height: _alto * d.locales / maximo, color: _azul),
                        if (d.generadas > 0) Container(width: 18, height: _alto * d.generadas / maximo, color: _verde),
                        if (_total(d.generadas, d.locales, d.fallidas) == 0) Container(width: 18, height: 2, color: t.border),
                      ],
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(_dias[d.fecha.weekday - 1], style: TextStyle(fontSize: 10, color: t.muted)),
                ],
              ),
            ),
          ),
      ],
    );
  }
}
