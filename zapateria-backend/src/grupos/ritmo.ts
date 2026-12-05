import { momentoMexico } from '../correo/resumen';

export const PAUSA_MS = 60 * 60 * 1000;
/** Un aviso sin respuesta deja de esperarse después de este tiempo. */
export const CADUCA_MS = 3 * 60 * 60 * 1000;
export const MAXIMO_AL_DIA = 4;
const HORA_INICIO = 9;
const HORA_FIN = 21;
const UN_DIA = 24 * 60 * 60 * 1000;

export interface Compartido {
  publicacionId: string;
  grupoId: string;
  fecha: Date;
}

export interface Enviado {
  publicacionId: string;
  grupoId: string;
  estado: string;
  createdAt: Date;
}

export interface Publicado {
  id: string;
  /** Fecha en que salió en Facebook. */
  fecha: string;
}

/** ¿Se puede mandar un aviso ahora? Cuida horario, pausa, máximo diario y pendientes. */
export function tocaAvisar(
  compartidos: Compartido[],
  avisos: Enviado[],
  ahora: Date,
): boolean {
  const { fecha, hora } = momentoMexico(ahora);
  if (hora < HORA_INICIO || hora >= HORA_FIN) return false;
  const esDeHoy = (f: Date) => momentoMexico(f).fecha === fecha;
  if (compartidos.filter((c) => esDeHoy(c.fecha)).length >= MAXIMO_AL_DIA)
    return false;
  if (avisos.filter((a) => esDeHoy(a.createdAt)).length >= MAXIMO_AL_DIA)
    return false;
  const hace = (f: Date) => ahora.getTime() - f.getTime();
  if (compartidos.some((c) => hace(c.fecha) < PAUSA_MS)) return false;
  return !avisos.some(
    (a) =>
      hace(a.createdAt) < (a.estado === 'pendiente' ? CADUCA_MS : PAUSA_MS),
  );
}

/**
 * El grupo que lleva más tiempo sin anuncio y un calzado que no se haya compartido (ni
 * avisado) en 24 horas, ni antes en ese grupo.
 */
export function elegir(
  grupos: { id: string }[],
  publicados: Publicado[],
  compartidos: Compartido[],
  avisos: Enviado[],
  ahora: Date,
) {
  const reciente = (f: Date) => ahora.getTime() - f.getTime() < UN_DIA;
  const usados = [
    ...compartidos.filter((c) => reciente(c.fecha)),
    ...avisos.filter((a) => reciente(a.createdAt)),
  ];
  const ocupados = new Set(usados.map((u) => u.publicacionId));
  const saltados = new Set(
    avisos
      .filter((a) => a.estado !== 'compartido' && reciente(a.createdAt))
      .map((a) => a.grupoId),
  );
  const veces = (id: string) =>
    compartidos.filter((c) => c.publicacionId === id).length;
  const candidatos = publicados
    .filter((p) => !ocupados.has(p.id))
    .sort(
      (a, b) => veces(a.id) - veces(b.id) || b.fecha.localeCompare(a.fecha),
    );
  const ultima = (id: string) =>
    Math.max(
      0,
      ...compartidos
        .filter((c) => c.grupoId === id)
        .map((c) => c.fecha.getTime()),
    );
  const cola = grupos
    .filter((g) => !saltados.has(g.id))
    .sort((a, b) => ultima(a.id) - ultima(b.id));
  for (const grupo of cola) {
    const publicacion = candidatos.find(
      (p) =>
        !compartidos.some(
          (c) => c.grupoId === grupo.id && c.publicacionId === p.id,
        ),
    );
    if (publicacion)
      return { grupoId: grupo.id, publicacionId: publicacion.id };
  }
  return null;
}
