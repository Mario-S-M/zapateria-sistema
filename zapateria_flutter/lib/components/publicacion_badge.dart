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

/// Logo de la red: Facebook o Instagram.
class LogoRed extends StatelessWidget {
  final String red;
  final double size;
  const LogoRed(this.red, {super.key, this.size = 20});

  @override
  Widget build(BuildContext context) {
    final instagram = red == 'instagram';
    final nombre = instagram ? 'Instagram' : 'Facebook';
    return Tooltip(
      message: 'Publicado en $nombre',
      child: Semantics(
        label: nombre,
        child: instagram
            ? CustomPaint(size: Size.square(size), painter: const _LogoInstagram())
            : Icon(Icons.facebook, size: size, color: const Color(0xFF1877F2)),
      ),
    );
  }
}

class _LogoInstagram extends CustomPainter {
  const _LogoInstagram();

  @override
  void paint(Canvas canvas, Size size) {
    final l = size.width;
    final cuadro = Offset.zero & size;
    final fondo = Paint()
      ..shader = const LinearGradient(
        begin: Alignment.bottomLeft,
        end: Alignment.topRight,
        colors: [Color(0xFFFEDA75), Color(0xFFFA7E1E), Color(0xFFD62976), Color(0xFF962FBF), Color(0xFF4F5BD5)],
      ).createShader(cuadro);
    canvas.drawRRect(RRect.fromRectAndRadius(cuadro.deflate(l * 0.06), Radius.circular(l * 0.26)), fondo);
    final trazo = Paint()
      ..color = Colors.white
      ..style = PaintingStyle.stroke
      ..strokeWidth = l * 0.08;
    canvas.drawRRect(RRect.fromRectAndRadius(cuadro.deflate(l * 0.23), Radius.circular(l * 0.16)), trazo);
    canvas.drawCircle(cuadro.center, l * 0.13, trazo);
    canvas.drawCircle(Offset(l * 0.66, l * 0.34), l * 0.045, Paint()..color = Colors.white);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// Dónde está publicado: logos de las redes y, si aplica, el estado.
class DondeEsta extends StatelessWidget {
  final Set<String> redes;
  final EstadoPublicacion estado;
  const DondeEsta({super.key, required this.redes, required this.estado});

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 6,
      crossAxisAlignment: WrapCrossAlignment.center,
      children: [
        for (final red in const ['facebook', 'instagram'])
          if (redes.contains(red)) LogoRed(red),
        // "Revisado" ya no dice nada de lo que está en redes.
        if (redes.isEmpty || estado == EstadoPublicacion.publicada) PublicacionChip(estado: estado),
      ],
    );
  }
}

/// Marca en el catálogo: no muestra nada si el zapato no tiene publicación.
class PublicacionBadge extends StatelessWidget {
  final String zapatoId;
  const PublicacionBadge({super.key, required this.zapatoId});

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: Listenable.merge([publicacionService.estados, publicacionService.redes]),
      builder: (_, __) {
        final estado = publicacionService.estados.value[zapatoId];
        return estado == null
            ? const SizedBox.shrink()
            : DondeEsta(redes: publicacionService.redes.value[zapatoId] ?? const {}, estado: estado);
      },
    );
  }
}
