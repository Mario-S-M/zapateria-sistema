/// Validaciones de los formularios de acceso. El servidor las vuelve a comprobar.
final _nombrePersona = RegExp(r"^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ .'\-]{1,39}$");

/// Letras que se pueden teclear en el nombre.
final letrasDeNombre = RegExp(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ .'\-]");

/// Sin espacios de más y con mayúscula inicial en cada palabra.
String ordenarNombre(String v) =>
    v.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).map((p) => p[0].toUpperCase() + p.substring(1)).join(' ');

String? validarNombre(String? v) {
  final n = ordenarNombre(v ?? '');
  if (n.isEmpty) return 'Escribe tu nombre';
  if (n.length < 2) return 'Tu nombre es muy corto';
  return _nombrePersona.hasMatch(n) ? null : 'Usa solo letras y espacios';
}

String? validarContrasena(String? v) {
  if (v == null || v.isEmpty) return 'Escribe la contraseña';
  return v.length < 8 ? 'Tiene al menos 8 caracteres' : null;
}

String? validarClaveNueva(String? v) {
  final c = v ?? '';
  if (c.length < 8) return 'Mínimo 8 caracteres';
  if (c != c.trim()) return 'No puede empezar ni terminar con espacios';
  if (!RegExp(r'[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]').hasMatch(c) || !RegExp(r'\d').hasMatch(c)) {
    return 'Combina letras y números';
  }
  return null;
}

String? validarCodigo(String? v) => RegExp(r'^\d{6}$').hasMatch(v?.trim() ?? '') ? null : 'Son 6 dígitos';

String? validarCorreo(String? v) =>
    RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]{2,}$').hasMatch(v?.trim() ?? '') ? null : 'Correo no válido';
