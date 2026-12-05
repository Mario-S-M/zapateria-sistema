// Decide qué anuncio toca preparar en qué grupo. Sin navegador: se puede probar solo.

export const PAUSA_MS = 60 * 60 * 1000;
export const MAXIMO_AL_DIA = 4;
const HORA_INICIO = 9;
const HORA_FIN = 21;
const UN_DIA = 24 * 60 * 60 * 1000;

/** Todas las veces que se compartió algo: { zapatoId, grupoId, fecha }. */
export function compartidos(resumen) {
  return resumen.flatMap((z) =>
    Object.entries(z.publicacion?.grupos ?? {}).map(([grupoId, fecha]) => ({
      zapatoId: z.zapatoId,
      grupoId,
      fecha: new Date(fecha),
    })),
  );
}

const aLas = (base, hora, dias = 0) => {
  const f = new Date(base);
  f.setDate(f.getDate() + dias);
  f.setHours(hora, 0, 0, 0);
  return f;
};

/** Desde cuándo se puede preparar el siguiente (puede ser ahora mismo). */
export function cuandoToca(hechos, ahora) {
  let toca = ahora;
  const ultimo = Math.max(0, ...hechos.map((h) => h.fecha.getTime()));
  if (ultimo + PAUSA_MS > toca.getTime()) toca = new Date(ultimo + PAUSA_MS);
  const delDia = hechos.filter((h) => h.fecha.toDateString() === toca.toDateString()).length;
  if (delDia >= MAXIMO_AL_DIA || toca.getHours() >= HORA_FIN) return aLas(toca, HORA_INICIO, 1);
  return toca.getHours() < HORA_INICIO ? aLas(toca, HORA_INICIO) : toca;
}

/**
 * El grupo que lleva más tiempo sin anuncio y un calzado publicado en Facebook, con
 * existencias, que no se haya compartido en las últimas 24 horas ni antes en ese grupo.
 */
export function elegir(grupos, resumen, ahora, omitidos = new Set()) {
  const hechos = compartidos(resumen);
  const recientes = new Set(hechos.filter((h) => ahora - h.fecha < UN_DIA).map((h) => h.zapatoId));
  const veces = (z) => Object.keys(z.publicacion.grupos ?? {}).length;
  const candidatos = resumen
    .filter((z) => z.publicacion?.redes?.facebook?.url && z.stock > 0 && !recientes.has(z.zapatoId))
    .sort(
      (a, b) =>
        veces(a) - veces(b) ||
        b.publicacion.redes.facebook.fecha.localeCompare(a.publicacion.redes.facebook.fecha),
    );
  const cola = grupos
    .filter((g) => !omitidos.has(g.id))
    .sort((a, b) => (a.ultimaVez ?? '').localeCompare(b.ultimaVez ?? ''));
  for (const grupo of cola) {
    const zapato = candidatos.find((z) => !z.publicacion.grupos?.[grupo.id]);
    if (zapato) return { grupo, zapato };
  }
  return null;
}

/** Mismo texto que arma la app en «Compartir en grupos». */
export function textoParaGrupo(zapato) {
  const p = zapato.publicacion;
  const desde = zapato.precios.length > 1 ? 'Desde ' : '';
  return `${p.titulo}\n${desde}$${p.precio}\n\n${p.descripcion}\n\n${p.redes.facebook.url}`;
}
