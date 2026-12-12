import { Apartado } from '../entities/apartado.entity';
import {
  diasRestantes,
  EXTENSION_DIAS,
  fechaLarga,
  MESES_CUPON,
  montoParaExtender,
} from '../apartado/reglas';
import type { Cupon } from '../entities/cupon.entity';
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

/** Lo que vale para todos los apartados (los montos de cada uno van en su resumen). */
const REGLA = `Tienes hasta la fecha de vencimiento (un mes desde que apartaste) para liquidar y recoger. Si abonas la mitad o más de tu saldo, se extiende ${EXTENSION_DIAS} días (solo se puede una vez). Si vence sin liquidarse, el apartado se cancela y lo que abonaste queda en un cupón de ${MESES_CUPON} meses que te mandamos por aquí.`;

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
    const extender = a.extendido
      ? '\n🔁 Ya se extendió una vez: ya no puede extenderse otra vez.'
      : saldo > 0
        ? `\n🔁 Para extenderlo ${EXTENSION_DIAS} días (una sola vez), abona ${pesos(montoParaExtender(saldo))} o más.`
        : '';
    return `Apartado ${a.folio}\n${items}\nTotal: ${pesos(a.total)} · Abonado: ${pesos(abonado)}\n💰 Saldo: ${pesos(saldo)}${vence}${extender}`;
  });
  return `${partes.join('\n\n')}\n\n${REGLA}`;
}

/** «mi cupón», «mis cupones», «cuánto tengo en cupón»…: quiere saber de su saldo a favor. */
export function pideCupon(texto: string): boolean {
  const t = sinAcentos(texto)
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return /\b(mi cupon|mis cupones|ver mi cupon|ver mis cupones|cuanto (tengo|me queda|me quedo) (en|de) (cupon|cupones)|cuanto tengo de saldo a favor|mi saldo a favor|saldo de mi cupon|tengo (algun )?cupon|tengo cupones)\b/.test(
    t,
  );
}

export const SIN_CUPON =
  'No encuentro un cupón activo a nombre de este número 🤔. Si te quedó saldo de un apartado vencido o de una compra, te llega por aquí con su código QR. Si crees que debería haber uno, pasa a la tienda y con gusto te ayudamos.';

const CUPON_USO =
  'Para usarlo, presenta el código QR en la tienda: quien lo presente puede canjearlo, y si usas menos del saldo, lo que sobra te llega en otro cupón con la misma vigencia.';

/** Cupones activos del cliente: monto, vigencia y cómo usarlos. Solo datos de la base. */
export function textoCupones(cupones: Cupon[]): string {
  const partes = cupones.map(
    (c) =>
      `🎟️ Cupón ${c.codigo}\n💰 Saldo: ${pesos(Number(c.saldo))}\n📅 Vigente hasta: ${fechaLarga(new Date(c.vence))}`,
  );
  const total = cupones.reduce((s, c) => s + Number(c.saldo), 0);
  const suma =
    cupones.length > 1 ? `\n\nEn total tienes ${pesos(total)} en cupones.` : '';
  return `${partes.join('\n\n')}${suma}\n\n${CUPON_USO}`;
}
