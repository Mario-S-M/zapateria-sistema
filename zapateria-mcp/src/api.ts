/**
 * Cliente HTTP de la API de la zapatería (NestJS). El backend no tiene login,
 * así que no hay token: solo se necesita la URL.
 */

const API_URL = (process.env.ZAPATERIA_API_URL || 'http://localhost:3000').replace(/\/+$/, '');

async function request(method: string, path: string, body?: unknown): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error(`No se pudo conectar con la zapatería en ${API_URL}. ¿Está encendido el backend / la Raspberry?`);
  }
  if (!res.ok) {
    const text = await res.text();
    let detalle = text;
    try {
      const j = JSON.parse(text);
      detalle = Array.isArray(j.message) ? j.message.join('; ') : (j.message ?? text);
    } catch { /* texto plano */ }
    throw new Error(`${method} ${path} → ${res.status}: ${detalle}`);
  }
  return res;
}

export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await request(method, path, body);
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

/** Sube una imagen a POST /upload/zapato-image (campo multipart "image"). */
export async function apiUploadImagen(nombre: string, contenido: Buffer): Promise<{ filePath: string }> {
  const fd = new FormData();
  fd.append('image', new Blob([new Uint8Array(contenido)], { type: 'image/jpeg' }), nombre);
  let res: Response;
  try {
    res = await fetch(`${API_URL}/upload/zapato-image`, { method: 'POST', body: fd });
  } catch {
    throw new Error(`No se pudo conectar con la zapatería en ${API_URL}.`);
  }
  const text = await res.text();
  if (!res.ok) throw new Error(`POST /upload/zapato-image → ${res.status}: ${text}`);
  return JSON.parse(text);
}

export { API_URL };
