import 'package:dio/dio.dart';
import '../models/cupon_models.dart';
import 'api_client.dart';

/// Prefijo con el que empiezan todos los códigos de cupón (el QR trae exactamente el código).
const String kPrefijoCupon = 'CUP-';

bool esCodigoCupon(String codigo) => codigo.trim().toUpperCase().startsWith(kPrefijoCupon);

class CuponService {
  final Dio _dio = apiClient.dio;

  /// Consulta un cupón por su código. Lanza [Exception] con un mensaje en español si no existe
  /// o no se puede consultar.
  Future<CuponModel> buscar(String codigo) async {
    final limpio = codigo.trim().toUpperCase();
    try {
      final response = await _dio.get('/cupones/${Uri.encodeComponent(limpio)}');
      return CuponModel.fromJson(Map<String, dynamic>.from(response.data as Map));
    } on DioException catch (e) {
      throw Exception(mensajeErrorCupon(e));
    }
  }

  /// Lista de cupones de la tienda. [estado]: ACTIVO, CANJEADO, VENCIDO (o null para todos).
  Future<CuponPage> listar({String? q, String? estado, int page = 1, int limit = 12}) async {
    try {
      final response = await _dio.get('/cupones', queryParameters: {
        if (q != null && q.trim().isNotEmpty) 'q': q.trim(),
        if (estado != null) 'estado': estado,
        'page': page,
        'limit': limit,
      });
      return CuponPage.fromJson(Map<String, dynamic>.from(response.data as Map));
    } on DioException catch (e) {
      throw Exception(mensajeErrorCupon(e));
    }
  }

  /// Dirección de la imagen del QR del cupón (el servidor la genera la primera vez).
  Future<String> qrUrl(String codigo) async {
    try {
      final response = await _dio.get('/cupones/${Uri.encodeComponent(codigo)}/qr');
      return (response.data as Map)['url'] as String;
    } on DioException catch (e) {
      throw Exception(mensajeErrorCupon(e));
    }
  }
}

/// Traduce el error HTTP a un texto claro para el vendedor.
String mensajeErrorCupon(DioException e) {
  final status = e.response?.statusCode;
  if (status == 404) return 'Ese cupón no existe';
  if (status == 400 || status == 409) {
    final data = e.response?.data;
    final msg = data is Map ? data['message'] : null;
    final texto = msg is List ? msg.join(', ') : msg?.toString();
    if (texto != null && texto.isNotEmpty) return texto;
    return 'Este cupón ya fue usado o está vencido';
  }
  if (e.response == null) return 'No se pudo conectar con el servidor';
  return 'No se pudo consultar el cupón';
}

final cuponService = CuponService();
