import { momentoMexico } from '../correo/resumen';

/** Turno que toca ahora (solo dentro de su hora: lo atrasado no se junta). */
export function turnoActual(horas: number[], ahora: Date): string | null {
  const { fecha, hora } = momentoMexico(ahora);
  return horas.includes(hora) ? `${fecha}T${hora}` : null;
}

/** Fecha del siguiente turno sin atender. */
export function proximoTurno(
  horas: number[],
  ultimoTurno: string | null,
  ahora: Date,
): Date | null {
  if (!horas.length) return null;
  for (let h = 0; h <= 48; h++) {
    const momento = new Date(ahora.getTime() + h * 60 * 60 * 1000);
    const turno = turnoActual(horas, momento);
    if (turno && turno !== ultimoTurno) {
      if (h === 0) return ahora;
      const inicio = new Date(momento);
      inicio.setUTCMinutes(0, 0, 0);
      return inicio;
    }
  }
  return null;
}

/** Avisos de la revisión automática que exigen que una persona mire el anuncio. */
export const avisoQueRetiene = (porVerificar: string[]) =>
  porVerificar.some((a) =>
    /no está en existencia|no muestra el calzado/i.test(a),
  );

/** Cambia las tallas, colores y precios del final por los de hoy. */
export function conFichaAlDia(descripcion: string, ficha: string): string {
  const inicio = descripcion.search(/^(🎨|📏)/mu);
  const cuerpo = inicio >= 0 ? descripcion.slice(0, inicio) : descripcion;
  return [cuerpo.trimEnd(), ficha].filter(Boolean).join('\n\n');
}
