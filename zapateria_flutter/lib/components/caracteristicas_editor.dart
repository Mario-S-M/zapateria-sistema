import 'package:flutter/material.dart';

/// Características de un calzado, iguales a las que propone la IA en el backend
/// (`caracteristicas.ts`). Se agrupan para poder revisarlas y corregirlas a mano.
const Map<String, List<(String clave, String nombre)>> kGruposCaracteristicas =
    {
  'Para quién es': [
    ('dama', 'Dama'),
    ('caballero', 'Caballero'),
    ('nina', 'Niña'),
    ('nino', 'Niño'),
    ('unisex', 'Unisex infantil'),
  ],
  'Para qué se usa': [
    ('formal', 'Formal'),
    ('informal', 'Informal'),
    ('trabajo', 'Trabajo'),
    ('descanso', 'Descanso / casa'),
    ('bano', 'Baño / alberca'),
    ('fiesta', 'Fiesta'),
    ('diario', 'Diario'),
    ('escolar', 'Escolar'),
    ('deporte', 'Deporte'),
    ('exterior', 'Campo'),
    ('lluvia', 'Lluvia'),
    ('caminata', 'Caminar mucho'),
    ('de_pie', 'Muchas horas de pie'),
    ('viaje', 'Viaje'),
  ],
  'Estilo': [
    ('elegante', 'Elegante'),
    ('casual', 'Casual'),
    ('juvenil', 'Juvenil'),
    ('clasico', 'Clásico'),
    ('brillante', 'Brillante'),
    ('con_adorno', 'Con adornos'),
  ],
  'Forma': [
    ('tacon', 'Tacón'),
    ('plano', 'Plano'),
    ('plataforma', 'Plataforma'),
    ('cerrado', 'Cerrado'),
    ('abierto', 'Abierto'),
    ('bota_alta', 'Bota alta'),
    ('agujetas', 'Agujetas'),
    ('velcro', 'Velcro'),
    ('hebilla', 'Hebilla'),
    ('sin_cierre', 'Sin cierre'),
  ],
  'Comodidad y material': [
    ('ligero', 'Ligero'),
    ('acolchado', 'Acolchado'),
    ('flexible', 'Flexible'),
    ('antiderrapante', 'Antiderrapante'),
    ('resistente', 'Resistente'),
    ('abrigador', 'Abrigador'),
    ('fresco', 'Fresco'),
    ('piel', 'Piel'),
    ('sintetico', 'Sintético'),
    ('textil', 'Tela / malla'),
    ('hule', 'Hule / EVA'),
  ],
};

final Map<String, String> _nombres = {
  for (final g in kGruposCaracteristicas.values)
    for (final c in g) c.$1: c.$2,
};

/// Nombre para mostrar de una característica (la clave si no se conoce).
String nombreCaracteristica(String clave) => _nombres[clave] ?? clave;

/// Etiquetas que se muestran de un vistazo en la tarjeta: para quién y para qué sirve.
const _clavesDeUso = [
  'dama',
  'caballero',
  'nina',
  'nino',
  'unisex',
  'formal',
  'informal',
  'trabajo',
  'descanso',
  'bano',
  'fiesta',
  'escolar',
  'deporte',
];

List<String> caracteristicasDeUso(List<String> todas) =>
    _clavesDeUso.where(todas.contains).toList();

/// Selector por grupos: la IA propone las características al dar de alta y aquí se corrigen.
class CaracteristicasEditor extends StatelessWidget {
  final List<String> seleccion;
  final ValueChanged<List<String>> onChanged;

  const CaracteristicasEditor({
    super.key,
    required this.seleccion,
    required this.onChanged,
  });

  void _alternar(String clave, bool activa) {
    final nueva = [...seleccion]..remove(clave);
    if (activa) nueva.add(clave);
    onChanged(nueva);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Características', style: theme.textTheme.titleMedium),
        const SizedBox(height: 4),
        Text(
          seleccion.isEmpty
              ? 'Aún sin características. La IA las propone al dar de alta; aquí también puedes marcarlas a mano.'
              : '${seleccion.length} marcadas. Las usa el asistente de WhatsApp para recomendar; corrige lo que no sea cierto.',
          style: theme.textTheme.bodySmall,
        ),
        for (final g in kGruposCaracteristicas.entries) ...[
          const SizedBox(height: 12),
          Text(g.key, style: theme.textTheme.labelLarge),
          const SizedBox(height: 6),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final c in g.value)
                FilterChip(
                  key: ValueKey('caracteristica-${c.$1}'),
                  label: Text(c.$2),
                  selected: seleccion.contains(c.$1),
                  visualDensity: VisualDensity.compact,
                  onSelected: (v) => _alternar(c.$1, v),
                ),
            ],
          ),
        ],
      ],
    );
  }
}
