/**
 * Reglas del apartado: plazo de un mes de calendario, extensión de una semana (una sola vez)
 * y vigencia del cupón. Mismos valores que `lib/utils/apartado_reglas.dart` de la app.
 */
/** Días que se suman al vencimiento original cuando un abono extiende el apartado. */
export const EXTENSION_DIAS = 7;
/** Un abono de al menos este porcentaje del saldo previo extiende el apartado. */
export const PORCENTAJE_EXTENSION = 0.5;
/** Vigencia del cupón, en meses de calendario. */
export const MESES_CUPON = 6;

/** Morelia no tiene horario de verano desde 2022: UTC-6 todo el año. */
const ZONA = 'America/Mexico_City';
/** Los avisos solo salen de día, en horas en que el cliente los lee. */
export const HORA_INICIO_AVISOS = 10;
export const HORA_FIN_AVISOS = 19;

export type Etapa = 'd7' | 'hoy';
/** Qué avisos ya se mandaron para la fecha de vencimiento actual (fecha ISO de cada envío). */
export type Recordatorios = Partial<Record<Etapa, string>>;

export const sumarDias = (f: Date, dias: number): Date =>
  new Date(f.getTime() + dias * 86_400_000);

/** Partes de la hora de pared de Morelia para un instante. */
const partesLocales = (f: Date) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: ZONA,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(f)
      .map((x) => [x.type, Number(x.value)]),
  ) as Record<string, number>;
  return {
    y: p.year,
    m: p.month - 1,
    d: p.day,
    h: p.hour,
    mi: p.minute,
    s: p.second,
    ms: f.getMilliseconds(),
  };
};

/** Instante cuya hora de pared en Morelia es la indicada. */
const deLocal = (
  y: number,
  m: number,
  d: number,
  h: number,
  mi: number,
  s: number,
  ms: number,
) => {
  const pared = Date.UTC(y, m, d, h, mi, s, ms);
  let t = pared;
  // Dos pasadas bastan para resolver el desfase de la zona en esa fecha.
  for (let i = 0; i < 2; i++) {
    const l = partesLocales(new Date(t));
    t += pared - Date.UTC(l.y, l.m, l.d, l.h, l.mi, l.s, ms);
  }
  return new Date(t);
};

/**
 * Suma meses de calendario en hora de Morelia, conservando la hora local y topando al
 * último día del mes (31 ene + 1 mes = 28 feb; 29 en bisiesto).
 */
export function sumarMeses(f: Date, meses: number): Date {
  const l = partesLocales(f);
  const total = l.m + meses;
  const y = l.y + Math.floor(total / 12);
  const m = ((total % 12) + 12) % 12;
  const ultimo = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return deLocal(y, m, Math.min(l.d, ultimo), l.h, l.mi, l.s, l.ms);
}

/** Vencimiento de un apartado creado en `fecha`: un mes de calendario. */
export const venceDesde = (fecha: Date): Date => sumarMeses(fecha, 1);

/** Vigencia de un cupón emitido en `desde`. */
export const venceCupon = (desde: Date): Date => sumarMeses(desde, MESES_CUPON);

/** Abono mínimo para extender: 50 % del saldo previo, redondeado hacia arriba a centavos. */
export const montoParaExtender = (saldoAntes: number): number =>
  Math.ceil(Math.round(saldoAntes * PORCENTAJE_EXTENSION * 100 * 1e6) / 1e6) /
  100;

/** ¿Este abono extiende el apartado? Solo una vez por apartado. */
export const extiende = (
  monto: number,
  saldoAntes: number,
  yaExtendido: boolean,
): boolean =>
  !yaExtendido &&
  saldoAntes > 0 &&
  Math.round(monto * 100) >= Math.round(montoParaExtender(saldoAntes) * 100);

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
 * Qué aviso toca hoy, si toca alguno: 1 semana antes y el día del vencimiento. Cada aviso se
 * manda una vez; si el servidor estuvo apagado ese día, `d7` se alcanza al día siguiente. Un
 * apartado ya extendido no recibe `d7`, solo `hoy`.
 */
export function etapaPendiente(
  dias: number,
  enviados: Recordatorios,
  extendido: boolean,
): Etapa | null {
  if (dias === 0 && !enviados.hoy) return 'hoy';
  if (!extendido && (dias === 7 || dias === 6) && !enviados.d7) return 'd7';
  return null;
}

/** ¿Ya terminó el día local del vencimiento? (se cancela al día siguiente) */
export const yaVencio = (vence: Date, ahora: Date): boolean =>
  diasRestantes(vence, ahora) < 0;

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
