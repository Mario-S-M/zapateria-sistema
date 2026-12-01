/**
 * Manejo de fotos locales: búsqueda de archivos recientes, miniaturas y
 * conversión a JPEG (sips, incluido en macOS) para cumplir lo que acepta el
 * backend (jpg/png/webp, máx. 5MB).
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import * as fsp from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';

const execFileP = promisify(execFile);

const EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif']);

function expandir(p: string): string {
  return p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : p;
}

export function carpetasFotos(): string[] {
  const raw = process.env.ZAPATERIA_FOTOS_DIRS || '~/Downloads,~/Desktop,~/Pictures';
  return raw.split(',').map((s) => expandir(s.trim())).filter(Boolean);
}

export interface FotoLocal { ruta: string; modificada: string; kb: number }

/** Imágenes modificadas en los últimos `minutos`, más recientes primero (un nivel de subcarpetas). */
export async function buscarRecientes(minutos: number, limite: number): Promise<FotoLocal[]> {
  const desde = Date.now() - minutos * 60_000;
  const out: (FotoLocal & { t: number })[] = [];
  async function revisar(dir: string, nivel: number) {
    let entradas;
    try { entradas = await fsp.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entradas) {
      if (e.name.startsWith('.')) continue;
      const ruta = path.join(dir, e.name);
      if (e.isDirectory()) { if (nivel < 1) await revisar(ruta, nivel + 1); continue; }
      if (!EXT.has(path.extname(e.name).toLowerCase())) continue;
      try {
        const st = await fsp.stat(ruta);
        if (st.mtimeMs >= desde) {
          out.push({ ruta, modificada: new Date(st.mtimeMs).toISOString(), kb: Math.round(st.size / 1024), t: st.mtimeMs });
        }
      } catch { /* ignorar */ }
    }
  }
  for (const d of carpetasFotos()) await revisar(d, 0);
  return out.sort((a, b) => b.t - a.t).slice(0, limite).map(({ t, ...f }) => f);
}

async function sips(args: string[]) {
  try {
    await execFileP('/usr/bin/sips', args);
  } catch (e: any) {
    throw new Error(`No se pudo convertir la imagen con sips: ${e?.stderr || e?.message || e}`);
  }
}

/** Devuelve la imagen como JPEG ≤1600px (el backend la vuelve a optimizar) y limpia el temporal. */
export async function prepararParaSubir(ruta: string): Promise<{ nombre: string; datos: Buffer }> {
  const abs = expandir(ruta);
  await fsp.access(abs).catch(() => { throw new Error(`No existe el archivo: ${ruta}`); });
  const tmp = path.join(os.tmpdir(), `zap-${randomUUID()}.jpg`);
  try {
    await sips(['-s', 'format', 'jpeg', '-s', 'formatOptions', '85', '-Z', '1600', abs, '--out', tmp]);
    const datos = await fsp.readFile(tmp);
    const base = path.basename(abs, path.extname(abs));
    return { nombre: `${base}.jpg`, datos };
  } finally {
    await fsp.rm(tmp, { force: true });
  }
}

/** Miniatura JPEG en base64 para que Claude pueda "ver" la foto. */
export async function miniatura(ruta: string, lado = 480): Promise<string> {
  const tmp = path.join(os.tmpdir(), `zap-th-${randomUUID()}.jpg`);
  try {
    await sips(['-s', 'format', 'jpeg', '-s', 'formatOptions', '60', '-Z', String(lado), ruta, '--out', tmp]);
    return (await fsp.readFile(tmp)).toString('base64');
  } finally {
    await fsp.rm(tmp, { force: true });
  }
}

/** Carpeta donde se respaldan las fotos originales (la "bandera" ORIGINAL-). */
export function carpetaOriginales(): string {
  return expandir(process.env.ZAPATERIA_ORIGINALES_DIR || '~/Pictures/Zapateria-Originales');
}

/** Descarga una imagen https a un archivo temporal y devuelve su ruta (el llamador lo borra). */
export async function descargarImagenATemp(url: string, maxBytes = 20 * 1024 * 1024): Promise<string> {
  if (!url.startsWith('https://')) throw new Error(`Solo se aceptan URLs https: ${url}`);
  const res = await fetch(url).catch(() => { throw new Error(`No se pudo descargar ${url}`); });
  if (!res.ok) throw new Error(`Descarga fallida (${res.status}) de ${url}`);
  const tipo = res.headers.get('content-type') ?? '';
  if (!tipo.startsWith('image/')) throw new Error(`La URL no es una imagen (content-type: ${tipo || 'desconocido'}).`);
  const datos = Buffer.from(await res.arrayBuffer());
  if (datos.length > maxBytes) throw new Error('La imagen pesa más de 20 MB.');
  const ext = tipo.includes('png') ? '.png' : tipo.includes('webp') ? '.webp' : tipo.includes('heic') ? '.heic' : '.jpg';
  const tmp = path.join(os.tmpdir(), `zap-dl-${randomUUID()}${ext}`);
  await fsp.writeFile(tmp, datos);
  return tmp;
}

const slug = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * Copia las fotos actuales del zapato a la Mac con prefijo ORIGINAL- y deja un
 * LEEME-originales.json (bandera + ruta en el servidor). Lanza error si no puede
 * respaldar alguna, para que el reemplazo se aborte sin tocar nada.
 */
export async function respaldarOriginales(zap: any, apiUrl: string): Promise<{ carpeta: string; archivos: string[] }> {
  const rutas: string[] = [...new Set<string>([zap.foto, ...(zap.fotos ?? [])].filter(Boolean))];
  let nombre = slug(`${zap.nombre}-${zap.modelo}`) || zap.id;
  // Dos zapatos pueden compartir nombre y modelo: si la carpeta ya es de otro, se desambigua con su ID.
  try {
    const dueno = JSON.parse(await fsp.readFile(path.join(carpetaOriginales(), nombre, 'LEEME-originales.json'), 'utf8'));
    if (dueno.zapatoId && dueno.zapatoId !== zap.id) nombre = `${nombre}-${String(zap.id).slice(0, 6)}`;
  } catch { /* carpeta nueva */ }
  const carpeta = path.join(carpetaOriginales(), nombre);
  await fsp.mkdir(carpeta, { recursive: true });

  const registro: any[] = [];
  const archivos: string[] = [];
  for (const [i, r] of rutas.entries()) {
    const rel = /^https?:\/\//.test(r) ? new URL(r).pathname : `/${r.replace(/^\/+/, '')}`;
    const res = await fetch(`${apiUrl}${rel}`).catch(() => null);
    if (!res || !res.ok) throw new Error(`No se pudo respaldar la foto ${r} (${res ? res.status : 'sin conexión'}). No se cambió nada.`);
    const archivo = `ORIGINAL-${nombre}-${i + 1}-${path.basename(rel)}`;
    await fsp.writeFile(path.join(carpeta, archivo), Buffer.from(await res.arrayBuffer()));
    archivos.push(archivo);
    registro.push({ servidor: r, archivo, era_principal: r === zap.foto });
  }

  const mf = path.join(carpeta, 'LEEME-originales.json');
  let previo: any = {};
  try { previo = JSON.parse(await fsp.readFile(mf, 'utf8')); } catch { /* primer respaldo */ }
  const fotos = [...(previo.fotos ?? [])];
  for (const r of registro) if (!fotos.some((f: any) => f.servidor === r.servidor)) fotos.push({ ...r, reemplazada: new Date().toISOString() });
  await fsp.writeFile(mf, JSON.stringify({
    bandera: 'ORIGINAL', producto: `${zap.nombre} ${zap.modelo}`, zapatoId: zap.id,
    nota: 'Fotos originales reemplazadas. Siguen en el servidor (uploads/zapatos/), fuera del carrusel.',
    fotos,
  }, null, 2));
  return { carpeta, archivos };
}
