import 'package:flutter/material.dart';
import 'package:zapateria_flutter/services/publicacion_service.dart';

extension EstadoPublicacionVista on EstadoPublicacion {
  String get etiqueta => switch (this) {
        EstadoPublicacion.borrador => 'Borrador',
        EstadoPublicacion.revisada => 'Revisado',
        EstadoPublicacion.publicada => 'En Marketplace',
        EstadoPublicacion.pausada => 'Pausado',
      };

  Color get color => switch (this) {
        EstadoPublicacion.borrador => Colors.grey,
        EstadoPublicacion.revisada => Colors.blue,
        EstadoPublicacion.publicada => Colors.green,
        EstadoPublicacion.pausada => Colors.orange,
      };
}

class PublicacionChip extends StatelessWidget {
  final EstadoPublicacion estado;
  const PublicacionChip({super.key, required this.estado});

  @override
  Widget build(BuildContext context) {
    final color = estado.color;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: color.withOpacity(0.12),
        borderRadius: BorderRadius.circular(6),
        border: Border.all(color: color.withOpacity(0.5)),
      ),
      child: Text(
        estado.etiqueta,
        style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: color),
      ),
    );
  }
}

/// Dónde está publicado automáticamente.
class EtiquetaRed extends StatelessWidget {
  final String red;
  const EtiquetaRed(this.red, {super.key});

  @override
  Widget build(BuildContext context) {
    final color = red == 'instagram' ? const Color(0xFFC13584) : const Color(0xFF1877F2);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: color.withOpacity(0.12),
        borderRadius: BorderRadius.circular(6),
        border: Border.all(color: color.withOpacity(0.5)),
      ),
      child: Text(
        red == 'instagram' ? '✓ Instagram' : '✓ Facebook',
        style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: color),
      ),
    );
  }
}

/// Marca en el catálogo: no muestra nada si el zapato no tiene publicación.
class PublicacionBadge extends StatelessWidget {
  final String zapatoId;
  const PublicacionBadge({super.key, required this.zapatoId});

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<Map<String, EstadoPublicacion>>(
      valueListenable: publicacionService.estados,
      builder: (_, estados, __) {
        final estado = estados[zapatoId];
        return estado == null ? const SizedBox.shrink() : PublicacionChip(estado: estado);
      },
    );
  }
}
