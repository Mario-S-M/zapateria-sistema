import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:dio/dio.dart';

const String baseUrl = String.fromEnvironment(
  'API_URL',
  defaultValue: kIsWeb ? '/api' : 'http://192.168.0.102:3000',
);

class ApiClient {
  late final Dio _dio;

  /// Token de la sesión de este dispositivo.
  String? token;

  /// Se llama cuando el servidor ya no reconoce la sesión.
  Future<void> Function()? alPerderSesion;

  ApiClient() {
    _dio = Dio(BaseOptions(
      baseUrl: baseUrl,
      connectTimeout: const Duration(seconds: 30),
      receiveTimeout: const Duration(seconds: 30),
      headers: {'Content-Type': 'application/json'},
    ));

    _dio.interceptors.add(InterceptorsWrapper(
      onRequest: (opciones, siguiente) {
        if (token != null) opciones.headers['Authorization'] = 'Bearer $token';
        siguiente.next(opciones);
      },
      onError: (error, siguiente) async {
        final enviado = error.requestOptions.headers['Authorization'];
        // Solo si el rechazo es de la sesión actual (no de una anterior ni del login).
        if (error.response?.statusCode == 401 && token != null && enviado == 'Bearer $token') {
          await alPerderSesion?.call();
        }
        siguiente.next(error);
      },
    ));

    // Sin cuerpos ni headers: llevan contraseñas y tokens.
    _dio.interceptors.add(LogInterceptor(
      request: false,
      requestHeader: false,
      requestBody: false,
      responseHeader: false,
      responseBody: false,
      error: true,
      logPrint: (obj) => print('$obj'),
    ));
  }

  Dio get dio => _dio;
}

final apiClient = ApiClient();
