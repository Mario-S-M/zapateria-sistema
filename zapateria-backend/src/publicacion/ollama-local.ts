import { request } from 'https';

/**
 * Respaldo: el Ollama de la Mac detrás de `ia-local/` (HTTPS con certificado propio y
 * contraseña). `OLLAMA_URL` admite varias direcciones (red local, Tailscale).
 */
export interface RespaldoLocal {
  urls: string[];
  token: string;
  ca: string;
  model: string;
}

export function respaldoLocal(
  env: NodeJS.ProcessEnv = process.env,
): RespaldoLocal | null {
  const urls = (env.OLLAMA_URL ?? '')
    .split(',')
    .map((u) => u.trim().replace(/\/+$/, ''))
    // Nunca se manda la contraseña sin cifrar.
    .filter((u) => u.startsWith('https://'));
  const { OLLAMA_TOKEN: token, OLLAMA_CA: ca, OLLAMA_MODEL: model } = env;
  if (!urls.length || !token || !ca || !model) return null;
  return { urls, token, ca: Buffer.from(ca, 'base64').toString(), model };
}

function pedir(
  url: string,
  r: RespaldoLocal,
  body: unknown,
  timeout: number,
): Promise<{ status: number; texto: string }> {
  return new Promise((resolve, reject) => {
    const datos = body === undefined ? undefined : JSON.stringify(body);
    const req = request(
      url,
      {
        method: datos ? 'POST' : 'GET',
        ca: r.ca,
        signal: AbortSignal.timeout(timeout),
        headers: {
          Authorization: `Bearer ${r.token}`,
          ...(datos
            ? {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(datos),
              }
            : {}),
        },
      },
      (res) => {
        const partes: Buffer[] = [];
        res.on('data', (p: Buffer) => partes.push(p));
        res.on('error', reject);
        res.on('end', () =>
          resolve({
            status: res.statusCode ?? 0,
            texto: Buffer.concat(partes).toString(),
          }),
        );
      },
    );
    req.on('error', reject);
    req.end(datos);
  });
}

/** Primera dirección que contesta bien (la Mac puede estar en LAN o solo por Tailscale). */
export async function direccionViva(r: RespaldoLocal): Promise<string | null> {
  const intentos = r.urls.map(async (u) => {
    const res = await pedir(`${u}/api/version`, r, undefined, 4000);
    if (res.status !== 200) throw new Error(String(res.status));
    return u;
  });
  return Promise.any(intentos).catch(() => null);
}

export async function chatLocal(
  r: RespaldoLocal,
  body: Record<string, unknown>,
): Promise<string> {
  const base = await direccionViva(r);
  if (!base) throw new Error('la Mac no responde');
  const res = await pedir(
    `${base}/api/chat`,
    r,
    { ...body, model: r.model },
    180000,
  );
  if (res.status !== 200) throw new Error(`respondió ${res.status}`);
  const json = JSON.parse(res.texto) as { message?: { content?: string } };
  return json.message?.content ?? '';
}
