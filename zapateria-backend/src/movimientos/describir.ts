/** Traduce método + ruta a algo que el dueño entienda. */
export interface Descripcion {
  recurso: string;
  accion: string;
  recursoId: string | null;
}

const NOMBRES: Record<string, string> = {
  zapatos: 'zapato',
  ventas: 'venta',
  apartados: 'apartado',
  'recordatorios-apartado': 'aviso de apartado',
  inventario: 'inventario',
  categorias: 'categoría',
  colores: 'color',
  marcas: 'marca',
  cupones: 'cupón',
  inversionistas: 'inversionista',
  publicaciones: 'publicación',
  whatsapp: 'whatsapp',
  grupos: 'grupo',
  programacion: 'programación',
  upload: 'foto',
  auth: 'sesión',
  agente: 'asesor',
  correo: 'correo',
};

const ESPECIALES: Record<string, string> = {
  merge: 'fusionar',
  abonos: 'abonar',
  entregar: 'entregar',
  probar: 'probar aviso',
  plantilla: 'enviar plantilla a Meta',
  cancelar: 'cancelar',
  generar: 'redactar con IA',
  bulk: 'ajustar existencias',
  increment: 'ajustar existencias',
  'zapato-image': 'subir',
  login: 'iniciar sesión',
  logout: 'cerrar sesión',
  confirmar: 'confirmar identidad',
  verificar: 'verificar código',
  recuperar: 'pedir recuperación',
  'cambiar-clave': 'cambiar contraseña',
  compartida: 'cambiar acceso compartido',
  redes: 'publicar en redes',
  compartido: 'marcar compartido en grupo',
  restablecer: 'cambiar clave',
  ticket: 'enviar ticket',
  resumen: 'enviar resumen',
  dueno: 'abrir área del dueño',
  conector: 'crear acceso de conector',
  sesion: 'iniciar conversación',
};

const VERBOS: Record<string, string> = {
  POST: 'crear',
  PUT: 'editar',
  PATCH: 'editar',
  DELETE: 'eliminar',
};

const esId = (s?: string) => !!s && /^[0-9a-f-]{36}$/i.test(s);

export function describir(metodo: string, ruta: string): Descripcion {
  const partes = ruta.split('?')[0].split('/').filter(Boolean);
  // En producción nginx quita /api; por si llega completo.
  if (partes[0] === 'api') partes.shift();
  const base = partes[0] ?? '';
  const recursoId = partes.find((p) => esId(p)) ?? null;
  const especial = [...partes].reverse().find((p) => ESPECIALES[p]);
  const recurso =
    base === 'auth' && partes[1] === 'cuentas'
      ? 'cuenta'
      : base === 'auth' && partes[1] === 'dispositivos'
        ? 'dispositivo'
        : (NOMBRES[base] ?? base);
  return {
    recurso,
    accion:
      especial === 'redes' && metodo !== 'POST'
        ? metodo === 'DELETE'
          ? 'bajar de redes'
          : 'editar en redes'
        : especial
          ? ESPECIALES[especial]
          : (VERBOS[metodo] ?? metodo),
    recursoId,
  };
}

/** Algo reconocible del registro afectado: nombre, folio o título. */
export function etiqueta(v: unknown): string {
  if (!v || typeof v !== 'object') return '';
  const o = v as Record<string, unknown>;
  for (const k of ['nombre', 'folio', 'titulo', 'cliente', 'clienteNombre']) {
    const x = o[k];
    if (typeof x === 'string' && x) {
      return typeof o.modelo === 'string' ? `${x} ${o.modelo}` : x;
    }
  }
  return '';
}

export function resumir(d: Descripcion, ...fuentes: unknown[]): string {
  const nombre = fuentes.map(etiqueta).find((x) => x) ?? '';
  const frase = ['iniciar sesión', 'cerrar sesión'].includes(d.accion)
    ? d.accion
    : `${d.accion} · ${d.recurso}`;
  return nombre ? `${frase}: ${nombre}` : frase;
}
