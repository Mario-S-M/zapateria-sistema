import { Apartado } from '../entities/apartado.entity';
import {
  ABONO_MINIMO_EXTENSION,
  DIAS_APARTADO,
  diasRestantes,
  fechaLarga,
} from '../apartado/reglas';
import { sinAcentos } from './consulta';

/** Botones de la plantilla del recordatorio. */
export const BOTON_VER_APARTADO = 'apartado:ver';
export const BOTON_COMO_ABONAR = 'apartado:abonar';

/** «mi apartado», «cuánto debo», «cuándo vence»…: quiere saber de su apartado. */
export function pideApartado(texto: string): boolean {
  const t = sinAcentos(texto)
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return /\b(mi apartado|mis apartados|estado de mi apartado|saldo de mi apartado|cuanto debo|cuanto me falta|cuando vence|vence mi apartado|ver mi apartado)\b/.test(
    t,
  );
}

const pesos = (n: number) =>
  `$${n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const REGLA = `Tienes ${DIAS_APARTADO} días desde el apartado para liquidar y recoger. Si abonas más de $${ABONO_MINIMO_EXTENSION}, se extiende otros ${DIAS_APARTADO} días desde la fecha del abono.`;

export const COMO_ABONAR = `Puedes abonar en la tienda (Plan de Ayala 700, Centro histórico, Morelia), en efectivo o con tarjeta. ${REGLA}`;

export const SIN_APARTADO =
  'No encuentro un apartado activo a nombre de este número 🤔. Si lo hiciste con otro número, mándame tu folio (empieza con «AP») o pasa a la tienda y con gusto te ayudamos.';

/** Resumen de los apartados activos del cliente: solo datos de la base, nada inventado. */
export function textoApartados(
  apartados: Apartado[],
  ahora = new Date(),
): string {
  const partes = apartados.map((a) => {
    const abonado = (a.abonos ?? []).reduce((s, x) => s + x.monto, 0);
    const saldo = Math.round((a.total - abonado) * 100) / 100;
    const items = (a.items ?? [])
      .map((i) => {
        const z = i.zapato;
        const nombre = z ? `${z.nombre} ${z.modelo}`.trim() : 'Zapato';
        const talla = i.talla != null ? ` · talla ${i.talla}` : '';
        return `• ${nombre}${talla}`;
      })
      .join('\n');
    let vence = '';
    if (a.vence) {
      const d = diasRestantes(a.vence, ahora);
      const cuando =
        d > 1
          ? `en ${d} días`
          : d === 1
            ? 'mañana'
            : d === 0
              ? 'hoy'
              : 'ya venció';
      vence = `\n📅 Vence: ${fechaLarga(a.vence)} (${cuando})`;
    }
    return `Apartado ${a.folio}\n${items}\nTotal: ${pesos(a.total)} · Abonado: ${pesos(abonado)}\n💰 Saldo: ${pesos(saldo)}${vence}`;
  });
  return `${partes.join('\n\n')}\n\n${REGLA}`;
}
