import { readFile } from 'fs/promises';
import { basename, join } from 'path';

const MAX_FOTOS = 3;

/**
 * Fotos del zapato en base64 para el modelo con visión. Solo lee de
 * `uploads/zapatos` (se usa el nombre del archivo, no la ruta guardada).
 */
export async function leerFotos(
  fotos: (string | null | undefined)[],
  carpeta = join(process.cwd(), 'uploads', 'zapatos'),
): Promise<string[]> {
  const nombres = [...new Set(fotos.filter((f): f is string => !!f))]
    .map((f) => basename(f.split('?')[0]))
    .filter((n) => /\.(jpe?g|png|webp)$/i.test(n))
    .slice(0, MAX_FOTOS);
  const leidas = await Promise.all(
    nombres.map((n) => readFile(join(carpeta, n), 'base64').catch(() => null)),
  );
  return leidas.filter((x): x is string => x !== null);
}
