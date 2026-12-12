/**
 * Reglas del apartado. Mismos valores que `kDiasApartado` y `kAbonoMinimoExtension` de
 * `zapateria_flutter/lib/config/business_config.dart` (el ticket y el bot los dicen igual).
 */
export const DIAS_APARTADO = 30;
/** Un abono MAYOR a este monto extiende el apartado otros 30 días desde la fecha del abono. */
export const ABONO_MINIMO_EXTENSION = 50;

/** Morelia no tiene horario de verano desde 2022: UTC-6 todo el año. */
const ZONA = 'America/Mexico_City';
/** Los avisos solo salen de día, en horas en que el cliente los lee. */
export const HORA_INICIO_AVISOS = 10;
export const HORA_FIN_AVISOS = 19;

export type Etapa = 'd15' | 'd7' | 'hoy';
/** Qué avisos ya se mandaron para la fecha de vencimiento actual (fecha ISO de cada envío). */
export type Recordatorios = Partial<Record<Etapa, string>>;

export const sumarDias = (f: Date, dias: number): Date =>
  new Date(f.getTime() + dias * 86_400_000);

/** Vencimiento de un apartado creado en `fecha`. */
export const venceDesde = (fecha: Date): Date =>
  sumarDias(fecha, DIAS_APARTADO);

/** Un abono así de grande extiende el apartado. */
export const extiende = (monto: number): boolean =>
  monto > ABONO_MINIMO_EXTENSION;

/** Fecha del día en Morelia, «2026-12-12». */
export const diaLocal = (f: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(f);

export const horaLocal = (f: Date): number =>
  Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: ZONA,
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(f),
  );

/** «11 de enero de 2027», para los mensajes. */
export const fechaLarga = (f: Date): string =>
  new Intl.DateTimeFormat('es-MX', {
    timeZone: ZONA,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(f);

const aUtc = (dia: string) => {
  const [y, m, d] = dia.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

/** Días de calendario (en Morelia) que faltan para que venza; 0 = vence hoy, negativo = ya venció. */
export const diasRestantes = (vence: Date, ahora: Date): number =>
  Math.round((aUtc(diaLocal(vence)) - aUtc(diaLocal(ahora))) / 86_400_000);

/**
 * Qué aviso toca hoy, si toca alguno: 15 días antes, 1 semana antes y el día del vencimiento.
 * Cada aviso se manda una vez; si el servidor estuvo apagado ese día, se alcanza al día siguiente
 * (sin avisos «retroactivos» para etapas que ya pasaron de largo).
 */
export function etapaPendiente(
  dias: number,
  enviados: Recordatorios,
): Etapa | null {
  if (dias === 0 && !enviados.hoy) return 'hoy';
  if ((dias === 7 || dias === 6) && !enviados.d7) return 'd7';
  if ((dias === 15 || dias === 14) && !enviados.d15) return 'd15';
  return null;
}

/** ¿Es hora de mandar avisos? */
export const enHorarioDeAvisos = (ahora: Date): boolean => {
  const h = horaLocal(ahora);
  return h >= HORA_INICIO_AVISOS && h < HORA_FIN_AVISOS;
};

/** Teléfono de 10 dígitos (o con lada 52) → «whatsapp:+52XXXXXXXXXX». null si no es válido. */
export function whatsappDeTelefonoMx(telefono: string | null): string | null {
  const d = (telefono ?? '').replace(/\D/g, '');
  const diez = d.length === 12 && d.startsWith('52') ? d.slice(2) : d;
  return /^\d{10}$/.test(diez) ? `whatsapp:+52${diez}` : null;
}

/** Últimos 10 dígitos de «whatsapp:+52…» o «whatsapp:+521…» (formato antiguo de México). */
export const diezDigitos = (whatsapp: string): string =>
  whatsapp.replace(/\D/g, '').slice(-10);
