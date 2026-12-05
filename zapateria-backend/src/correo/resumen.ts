import { fechaHora, pesos } from './plantillas';

/** México (centro) ya no cambia de horario: siempre UTC-6. */
export function momentoMexico(ahora: Date): { fecha: string; hora: number } {
  const local = new Date(ahora.getTime() - 6 * 60 * 60 * 1000);
  return { fecha: local.toISOString().slice(0, 10), hora: local.getUTCHours() };
}

export function rangoDelDia(fecha: string): [Date, Date] {
  const desde = new Date(`${fecha}T00:00:00-06:00`);
  return [desde, new Date(desde.getTime() + 24 * 60 * 60 * 1000)];
}

interface Mov {
  fecha: Date;
  accion: string;
  recurso: string;
  resumen: string;
  dispositivoNombre: string;
  ok: boolean;
  antes: unknown;
  despues: unknown;
}

const precio = (v: unknown) =>
  (v as { precioPublico?: number | string } | null)?.precioPublico;

/** Borrados, cancelaciones, ventas editadas y cambios de precio que sí ocurrieron. */
export function delicados(movimientos: Mov[]): string[] {
  return movimientos
    .filter((m) => m.ok)
    .map((m) => {
      const antes = precio(m.antes);
      const despues = precio(m.despues);
      const cambioPrecio =
        m.recurso === 'zapato' &&
        m.accion === 'editar' &&
        antes !== undefined &&
        despues !== undefined &&
        Number(antes) !== Number(despues);
      const esDelicado =
        cambioPrecio ||
        ['eliminar', 'fusionar', 'cancelar'].includes(m.accion) ||
        (m.recurso === 'venta' && m.accion === 'editar');
      if (!esDelicado) return null;
      const extra = cambioPrecio
        ? ` (${pesos(antes)} → ${pesos(despues)})`
        : '';
      return `${fechaHora(m.fecha)} · ${m.dispositivoNombre}: ${m.resumen}${extra}`;
    })
    .filter((x): x is string => !!x)
    .slice(0, 100);
}
