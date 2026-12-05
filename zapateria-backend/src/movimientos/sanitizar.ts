const SECRETO =
  /contrase|password|clave|token|secret|authorization|hash|desafio|confianza|^codigo$|^actual$|^nueva$/i;
const MAX_TEXTO = 500;
const MAX_JSON = 60000;

function limpiar(v: unknown, nivel: number): unknown {
  if (typeof v === 'string') {
    return v.length > MAX_TEXTO ? `${v.slice(0, MAX_TEXTO)}…` : v;
  }
  if (v instanceof Date) return v.toISOString();
  if (v === null || typeof v !== 'object') return v;
  if (Buffer.isBuffer(v)) return '[archivo]';
  if (nivel > 6) return '…';
  if (Array.isArray(v)) return v.map((x) => limpiar(x, nivel + 1));
  return Object.fromEntries(
    Object.entries(v as Record<string, unknown>).map(([k, x]) => [
      k,
      SECRETO.test(k) ? '[oculto]' : limpiar(x, nivel + 1),
    ]),
  );
}

/** Copia sin contraseñas ni tokens y de tamaño acotado, apta para guardar. */
export function sanitizar(v: unknown): unknown {
  if (v === undefined || v === null) return null;
  const limpio = limpiar(v, 0);
  const texto = JSON.stringify(limpio);
  if (texto === '{}') return null;
  return texto.length > MAX_JSON
    ? { truncado: true, inicio: texto.slice(0, 2000) }
    : limpio;
}
