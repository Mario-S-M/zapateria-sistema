import 'package:flutter_test/flutter_test.dart';
import 'package:zapateria_flutter/utils/nombre_equipo.dart';
import 'package:zapateria_flutter/utils/validaciones.dart';

void main() {
  test('el nombre admite acentos y rechaza números o vacío', () {
    expect(validarNombre('  maría   josé '), isNull);
    expect(ordenarNombre('  maría   josé '), 'María José');
    expect(validarNombre(''), 'Escribe tu nombre');
    expect(validarNombre('a'), isNotNull);
    expect(validarNombre('Juan123'), isNotNull);
  });

  test('la clave nueva exige longitud, letras y números', () {
    expect(validarClaveNueva('abc123'), isNotNull);
    expect(validarClaveNueva('solamente'), isNotNull);
    expect(validarClaveNueva(' clave1234'), isNotNull);
    expect(validarClaveNueva('clave1234'), isNull);
  });

  test('código y correo', () {
    expect(validarCodigo('012345'), isNull);
    expect(validarCodigo('12a456'), isNotNull);
    expect(validarCorreo('a@b.mx'), isNull);
    expect(validarCorreo('a@b'), isNotNull);
  });

  test('reconoce el sistema del navegador', () {
    expect(sistemaWeb('Mozilla/5.0 (Linux; Android 15)'), 'Android');
    expect(sistemaWeb('Mozilla/5.0 (Macintosh; Intel Mac OS X)'), 'Mac');
  });
}
