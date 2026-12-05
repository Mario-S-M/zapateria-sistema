import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import '../models/models.dart';
import '../utils/error_utils.dart';
import '../utils/price_utils.dart';
import 'api_client.dart';

enum EstadoPublicacion { borrador, revisada, publicada, pausada }

EstadoPublicacion _estado(String? v) => EstadoPublicacion.values.firstWhere(
      (e) => e.name == v,
      orElse: () => EstadoPublicacion.borrador,
    );

List<String> _textos(dynamic v) => (v as List? ?? []).whereType<String>().toList();

String _publicadoEl(Map? p) {
  final fechas = [
    for (final r in ((p?['redes'] as Map?)?.values ?? const [])) (r as Map)['fecha'] as String? ?? '',
    p?['publicadaEn'] as String? ?? '',
  ]..sort();
  return fechas.last;
}

/// Un zapato del catálogo con su publicación en Marketplace (si ya tiene).
class ZapatoPublicable {
  final String zapatoId;
  final String nombre;
  final String modelo;
  final String? marca;
  final List<String> fotos;
  final int stock;
  final double precio;
  final String? publicacionId;
  final EstadoPublicacion? estado;
  final List<String> alertas;
  /// Redes donde ya está publicado (facebook, instagram).
  final Set<String> redes;

  /// Última vez que se publicó, para listar primero lo más reciente.
  final String publicadoEl;

  bool get publicado =>
      redes.isNotEmpty || estado == EstadoPublicacion.publicada || estado == EstadoPublicacion.pausada;

  ZapatoPublicable.fromJson(Map<String, dynamic> j)
      : zapatoId = j['zapatoId'] as String,
        nombre = j['nombre'] as String,
        modelo = j['modelo'] as String,
        marca = j['marca'] as String?,
        fotos = _textos(j['fotos']),
        stock = (j['stock'] as num).toInt(),
        precio = parsePrice(j['precio']),
        publicacionId = (j['publicacion'] as Map?)?['id'] as String?,
        redes = {...?((j['publicacion'] as Map?)?['redes'] as Map?)?.keys.cast<String>()},
        publicadoEl = _publicadoEl(j['publicacion'] as Map?),
        estado = j['publicacion'] == null ? null : _estado((j['publicacion'] as Map)['estado'] as String?),
        alertas = _textos(j['alertas']);
}

/// Un color del zapato con las tallas que quedan (vacío = agotado).
class ColorDisponible {
  final ColorModel color;
  final List<({double talla, int cantidad})> tallas;

  ColorDisponible.fromJson(Map<String, dynamic> j)
      : color = ColorModel(
          id: '',
          nombre: j['nombre'] as String,
          hexadecimal: j['hexadecimal'] as String?,
          isCombo: j['isCombo'] as bool?,
          primaryColor: j['primaryColor'] as String?,
          secondaryColor: j['secondaryColor'] as String?,
          createdAt: '',
          updatedAt: '',
        ),
        tallas = [
          for (final t in (j['tallas'] as List? ?? []))
            (talla: (t['talla'] as num).toDouble(), cantidad: (t['cantidad'] as num).toInt()),
        ];

  int get pares => tallas.fold(0, (s, t) => s + t.cantidad);
}

class PublicacionDetalle {
  final String id;
  final String zapatoId;
  final String zapatoNombre;
  final EstadoPublicacion estado;
  final String titulo;
  final String descripcion;
  final double precio;
  final String url;
  final List<String> porVerificar;
  final List<String> fotos;
  final List<String> alertas;
  final int stock;
  final List<ColorDisponible> colores;
  final List<({double precio, List<double> tallas})> precios;

  /// Solo tras generar con IA: 'openrouter' o 'local'.
  final String? generadoPor;

  /// Dónde se publicó automáticamente: destino → enlace.
  final Map<String, String> redes;
  final Set<String> redesDisponibles;

  /// Grupos de Facebook donde ya se compartió.
  final Set<String> compartidoEn;

  PublicacionDetalle.fromJson(Map<String, dynamic> j)
      : compartidoEn = {...?(j['grupos'] as Map?)?.keys.cast<String>()},
        redes = {
          for (final e in (j['redes'] as Map? ?? {}).entries) e.key as String: (e.value as Map)['url'] as String? ?? '',
        },
        redesDisponibles = {
          for (final e in (j['redesDisponibles'] as Map? ?? {}).entries)
            if (e.value == true) e.key as String,
        },
        id = j['id'] as String,
        generadoPor = j['generadoPor'] as String?,
        zapatoId = j['zapatoId'] as String,
        zapatoNombre = j['zapatoNombre'] as String,
        estado = _estado(j['estado'] as String?),
        titulo = j['titulo'] as String,
        descripcion = j['descripcion'] as String,
        precio = parsePrice(j['precio']),
        url = j['url'] as String? ?? '',
        porVerificar = _textos(j['porVerificar']),
        fotos = _textos(j['fotos']),
        alertas = _textos(j['alertas']),
        stock = ((j['ficha'] as Map)['stock'] as num).toInt(),
        colores = [
          for (final c in (j['colores'] as List? ?? [])) ColorDisponible.fromJson(c as Map<String, dynamic>),
        ],
        precios = [
          for (final p in ((j['ficha'] as Map)['precios'] as List? ?? []))
            (
              precio: parsePrice(p['precio']),
              tallas: [for (final t in p['tallas'] as List) (t as num).toDouble()],
            ),
        ];
}

/// Cuota gratuita de IA del día (de toda la cuenta de OpenRouter).
class CuotaIa {
  final int usadas;
  final int limite;
  final int restantes;
  final DateTime reinicia;

  /// 'disponible', 'apagado' o 'sin_configurar': el Ollama de la Mac.
  final String respaldo;
  final List<({DateTime fecha, int generadas, int locales, int fallidas})> historial;

  CuotaIa.fromJson(Map<String, dynamic> j)
      : usadas = (j['usadas'] as num).toInt(),
        limite = (j['limite'] as num).toInt(),
        restantes = (j['restantes'] as num).toInt(),
        reinicia = DateTime.parse(j['reinicia'] as String).toLocal(),
        respaldo = j['respaldo'] as String? ?? 'sin_configurar',
        historial = [
          for (final d in j['historial'] as List)
            (
              fecha: DateTime.parse(d['fecha'] as String),
              generadas: (d['generadas'] as num).toInt(),
              locales: (d['locales'] as num? ?? 0).toInt(),
              fallidas: (d['fallidas'] as num).toInt(),
            ),
        ];
}

class PublicacionService {
  final Dio _dio = apiClient.dio;

  /// Estado por zapato, para marcar en el catálogo lo que ya está en Marketplace.
  final estados = ValueNotifier<Map<String, EstadoPublicacion>>({});

  /// Redes donde está cada zapato, para mostrar sus logos en el catálogo.
  final redes = ValueNotifier<Map<String, Set<String>>>({});

  Future<List<ZapatoPublicable>> getResumen() async {
    final response = await _dio.get('/publicaciones');
    final lista = (response.data as List).map((j) => ZapatoPublicable.fromJson(j as Map<String, dynamic>)).toList();
    redes.value = {
      for (final z in lista)
        if (z.redes.isNotEmpty) z.zapatoId: z.redes,
    };
    estados.value = {
      for (final z in lista)
        if (z.estado != null) z.zapatoId: z.estado!,
    };
    return lista;
  }

  /// Última cuota conocida; los medidores se redibujan cuando cambia.
  final cuota = ValueNotifier<CuotaIa?>(null);
  final cuotaError = ValueNotifier<String?>(null);

  Future<void> refrescarCuota() async {
    try {
      final r = await _dio.get('/publicaciones/cuota');
      cuota.value = CuotaIa.fromJson(r.data as Map<String, dynamic>);
      cuotaError.value = null;
    } catch (e) {
      cuotaError.value = friendlyError(e);
    }
  }

  Future<PublicacionDetalle> crear(String zapatoId) async =>
      _detalle(await _dio.post('/publicaciones', data: {'zapatoId': zapatoId}));

  Future<PublicacionDetalle> getOne(String id) async => _detalle(await _dio.get('/publicaciones/$id'));

  /// La IA puede tardar más que el timeout normal del cliente.
  Future<PublicacionDetalle> generar(String id) async {
    try {
      return _detalle(await _dio.post(
        '/publicaciones/$id/generar',
        options: Options(receiveTimeout: const Duration(seconds: 200)),
      ));
    } finally {
      refrescarCuota();
    }
  }

  Future<PublicacionDetalle> actualizar(
    String id, {
    required String titulo,
    required String descripcion,
    required double precio,
    required String url,
    EstadoPublicacion? estado,
  }) async =>
      _detalle(await _dio.put('/publicaciones/$id', data: {
        'titulo': titulo,
        'descripcion': descripcion,
        'precio': precio,
        'url': url,
        if (estado != null) 'estado': estado.name,
      }));

  /// Publica en la Página de Facebook y/o Instagram. Devuelve el resultado de cada una.
  Future<List<({String destino, bool ok, String? error})>> publicarEnRedes(
      String id, List<String> destinos, bool repetir) async {
    final r = await _dio.post(
      '/publicaciones/$id/redes',
      data: {'destinos': destinos, 'repetir': repetir},
      options: Options(receiveTimeout: const Duration(seconds: 180)),
    );
    return [
      for (final x in r.data['resultados'] as List)
        (destino: x['destino'] as String, ok: x['ok'] as bool, error: x['error'] as String?),
    ];
  }

  /// Lleva el texto actual a la publicación de Facebook.
  Future<void> actualizarEnFacebook(String id) async {
    await _dio.put('/publicaciones/$id/redes');
  }

  /// Borra la publicación de esa red.
  Future<void> bajarDeRed(String id, String destino) async {
    await _dio.delete('/publicaciones/$id/redes/$destino');
  }

  Future<void> eliminar(String id) async {
    await _dio.delete('/publicaciones/$id');
  }

  PublicacionDetalle _detalle(Response response) {
    final d = PublicacionDetalle.fromJson(response.data as Map<String, dynamic>);
    redes.value = {...redes.value, d.zapatoId: d.redes.keys.toSet()};
    estados.value = {...estados.value, d.zapatoId: d.estado};
    return d;
  }
}

final publicacionService = PublicacionService();
