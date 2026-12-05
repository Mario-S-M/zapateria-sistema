import 'api_client.dart';

class GrupoFacebook {
  final String id;
  final String nombre;
  final String url;
  final String? nota;

  /// Última vez que se compartió algo en el grupo.
  final DateTime? ultimaVez;

  GrupoFacebook.fromJson(Map<String, dynamic> j)
      : id = j['id'] as String,
        nombre = j['nombre'] as String,
        url = j['url'] as String,
        nota = j['nota'] as String?,
        ultimaVez = DateTime.tryParse(j['ultimaVez'] as String? ?? '')?.toLocal();
}

class GruposService {
  Future<List<GrupoFacebook>> listar() async {
    final r = await apiClient.dio.get('/grupos');
    return [for (final g in r.data as List) GrupoFacebook.fromJson(g as Map<String, dynamic>)];
  }

  Future<void> crear(String nombre, String url) async {
    await apiClient.dio.post('/grupos', data: {'nombre': nombre, 'url': url});
  }

  Future<void> eliminar(String id) async {
    await apiClient.dio.delete('/grupos/$id');
  }

  /// Marca o desmarca un anuncio como compartido en un grupo.
  Future<void> marcar(String publicacionId, String grupoId, bool compartido) async {
    final ruta = '/publicaciones/$publicacionId/compartido/$grupoId';
    if (compartido) {
      await apiClient.dio.put(ruta);
    } else {
      await apiClient.dio.delete(ruta);
    }
  }
}

final gruposService = GruposService();
