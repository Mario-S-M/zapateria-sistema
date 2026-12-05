export interface DiaUso {
  fecha: string;
  generadas: number;
  /** Generadas con el respaldo local; no gastan cuota. */
  locales: number;
  fallidas: number;
}

const ZONA = 'America/Mexico_City';
const dia = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: ZONA });

/** La cuota gratuita de OpenRouter se renueva a las 00:00 UTC. */
export function proximoReinicio(ahora: Date): Date {
  return new Date(
    Date.UTC(
      ahora.getUTCFullYear(),
      ahora.getUTCMonth(),
      ahora.getUTCDate() + 1,
    ),
  );
}

/** Usos de los últimos [dias] días (hora de México), incluidos los días en cero. */
export function historial(
  usos: { ok: boolean; origen?: string; createdAt: Date }[],
  ahora: Date,
  dias = 7,
): DiaUso[] {
  return Array.from({ length: dias }, (_, i) => {
    const fecha = dia(
      new Date(ahora.getTime() - (dias - 1 - i) * 24 * 60 * 60 * 1000),
    );
    const delDia = usos.filter((u) => dia(u.createdAt) === fecha);
    return {
      fecha,
      generadas: delDia.filter((u) => u.ok && u.origen !== 'local').length,
      locales: delDia.filter((u) => u.ok && u.origen === 'local').length,
      fallidas: delDia.filter((u) => !u.ok).length,
    };
  });
}
