import { createHash, randomBytes, scrypt, timingSafeEqual } from 'crypto';

const LARGO = 64;

const derivar = (clave: string, sal: string) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(clave, sal, LARGO, (e, k) => (e ? reject(e) : resolve(k))),
  );

export async function hashClave(clave: string): Promise<string> {
  const sal = randomBytes(16).toString('hex');
  return `scrypt$${sal}$${(await derivar(clave, sal)).toString('hex')}`;
}

export async function verificarClave(
  clave: string,
  guardado: string,
): Promise<boolean> {
  const [tipo, sal, hash] = guardado.split('$');
  if (tipo !== 'scrypt' || !sal || !hash) return false;
  const esperado = Buffer.from(hash, 'hex');
  const real = await derivar(clave, sal);
  return real.length === esperado.length && timingSafeEqual(real, esperado);
}

export const nuevoToken = () => randomBytes(32).toString('base64url');

/** Los tokens son aleatorios y largos: basta SHA-256 para buscarlos. */
export const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');
