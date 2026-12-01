#!/usr/bin/env node
/**
 * Servidor MCP de Zapatería La Prodigiosa (stdio, local). Expone la API REST del
 * backend como herramientas para Claude Desktop: catálogo, fotos, colores, tallas,
 * inventario, ventas, apartados y auditoría de productos.
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import * as fsp from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import { api, apiUploadImagen, API_URL } from './api.js';
import { buscarRecientes, carpetasFotos, descargarImagenATemp, miniatura, prepararParaSubir, respaldarOriginales } from './fotos.js';
import { precioParaTalla, tallasDelRango } from './precios.js';
import { auditarZapato } from './auditoria.js';

const server = new McpServer({ name: 'zapateria', version: '1.0.0' });

type Contenido = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string };
type Resultado = { content: Contenido[]; isError?: boolean };

function ok(data: unknown): Resultado {
  const text = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  return { content: [{ type: 'text', text }] };
}

/** Envuelve el handler: errores como texto legible; si devuelve {__content} se pasa tal cual. */
function tool<A>(fn: (args: A) => Promise<unknown>) {
  return async (args: A): Promise<Resultado> => {
    try {
      const r: any = await fn(args);
      if (r && typeof r === 'object' && Array.isArray(r.__content)) return { content: r.__content };
      return ok(r);
    } catch (e: any) {
      return { content: [{ type: 'text', text: `Error: ${e?.message ?? e}` }], isError: true };
    }
  };
}

const LECTURA = { readOnlyHint: true, openWorldHint: false };
const ESCRITURA = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
const BORRADO = { readOnlyHint: false, destructiveHint: true, openWorldHint: false };
const CONFIRMAR = ' Pide confirmación a Mario antes de ejecutarla.';

// ── Resolución de referencias ───────────────────────────────────────────────────
const esUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const norm = (s: string) => s.trim().toLowerCase();

async function resolverColor(ref: string): Promise<any> {
  const colores: any[] = await api('GET', '/colores');
  const c = colores.find((x) => x.id === ref) ?? colores.find((x) => norm(x.nombre) === norm(ref));
  if (!c) {
    throw new Error(`No existe el color "${ref}". Colores: ${colores.map((x) => x.nombre).join(', ') || '(ninguno)'}. Créalo con crear_color.`);
  }
  return c;
}

async function resolverZapato(ref: { id?: string; codigoBarras?: string }): Promise<any> {
  if (ref.id) return api('GET', `/zapatos/${ref.id}`);
  if (ref.codigoBarras) return api('GET', `/zapatos/codigo/${encodeURIComponent(ref.codigoBarras)}`);
  throw new Error('Indica el id o el codigoBarras del zapato.');
}

async function resolverNombre(coleccion: 'categorias' | 'marcas' | 'inversionistas', ref?: string) {
  if (!ref) return undefined;
  if (esUuid(ref)) return ref;
  const lista: any[] = await api('GET', `/${coleccion}`);
  const x = lista.find((i) => norm(i.nombre) === norm(ref));
  if (!x) throw new Error(`No existe "${ref}" en ${coleccion}. Opciones: ${lista.map((i) => i.nombre).join(', ')}`);
  return x.id;
}

async function subirFotos(rutas: string[]): Promise<string[]> {
  const out: string[] = [];
  for (const r of rutas) {
    const { nombre, datos } = await prepararParaSubir(r);
    out.push((await apiUploadImagen(nombre, datos)).filePath);
  }
  return out;
}

const resumenZapato = (z: any, stock: Map<string, number>) => ({
  id: z.id,
  codigoBarras: z.codigoBarras,
  nombre: z.nombre,
  modelo: z.modelo,
  precioPublico: Number(z.precioPublico),
  tallas: `${z.medidaInicio}–${z.medidaFin}`,
  categoria: z.categoria?.nombre ?? null,
  marca: z.marca?.nombre ?? null,
  colores: (z.colores ?? []).map((c: any) => c.color?.nombre).filter(Boolean),
  fotos: new Set([z.foto, ...(z.fotos ?? [])].filter(Boolean)).size,
  stockTotal: stock.get(z.id) ?? 0,
});

async function mapaStock(): Promise<Map<string, number>> {
  const inv: any[] = await api('GET', '/inventario');
  const m = new Map<string, number>();
  for (const i of inv) m.set(i.zapatoId, (m.get(i.zapatoId) ?? 0) + Number(i.cantidad));
  return m;
}

// ── Estado ──────────────────────────────────────────────────────────────────────
server.registerTool('estado_conexion', {
  title: 'Estado de la conexión',
  description: 'Muestra a qué servidor de la zapatería está conectado Claude y cuántos zapatos hay. Úsalo para comprobar que todo funciona.',
  inputSchema: {},
  annotations: LECTURA,
}, tool(async () => {
  const z: any[] = await api('GET', '/zapatos');
  return { servidor: API_URL, zapatos: z.length, carpetasDeFotos: carpetasFotos() };
}));

// ── Fotos ───────────────────────────────────────────────────────────────────────
server.registerTool('buscar_fotos_recientes', {
  title: 'Buscar fotos recientes en la Mac',
  description: 'Claude Desktop no puede reenviar a un conector las imágenes adjuntas en el chat, así que esta herramienta busca en la Mac (Descargas, Escritorio, Imágenes…) las fotos guardadas hace poco y devuelve su ruta con una miniatura para identificarlas. Compara las miniaturas con lo que Mario adjuntó y usa las rutas correctas en subir_fotos_zapato o crear_zapato.',
  inputSchema: {
    minutos: z.number().int().positive().max(1440).default(30).describe('Antigüedad máxima en minutos'),
    limite: z.number().int().positive().max(20).default(8).describe('Máximo de fotos'),
  },
  annotations: LECTURA,
}, tool(async ({ minutos, limite }: { minutos: number; limite: number }) => {
  const fotos = await buscarRecientes(minutos, limite);
  const content: Contenido[] = [{
    type: 'text',
    text: fotos.length
      ? `Fotos encontradas (más recientes primero):\n${fotos.map((f, i) => `${i + 1}. ${f.ruta} (${f.kb} KB, ${f.modificada})`).join('\n')}`
      : `No encontré fotos de los últimos ${minutos} min en: ${carpetasFotos().join(', ')}. Guarda las fotos en una de esas carpetas (o amplía "minutos").`,
  }];
  for (const f of fotos) {
    try { content.push({ type: 'image', data: await miniatura(f.ruta), mimeType: 'image/jpeg' }); } catch { /* sin miniatura */ }
  }
  return { __content: content };
}));

server.registerTool('subir_fotos_zapato', {
  title: 'Subir fotos a un zapato',
  description: 'Sube fotos (rutas absolutas de la Mac, de buscar_fotos_recientes) a un zapato existente y las agrega a su galería. HEIC se convierte a JPEG. Si `principal` es true, la primera foto pasa a ser la foto principal.',
  inputSchema: {
    zapatoId: z.string().describe('ID del zapato'),
    rutas: z.array(z.string()).min(1).max(10).describe('Rutas absolutas de las fotos'),
    principal: z.boolean().default(false),
  },
  annotations: ESCRITURA,
}, tool(async ({ zapatoId, rutas, principal }: { zapatoId: string; rutas: string[]; principal: boolean }) => {
  const zap = await api('GET', `/zapatos/${zapatoId}`);
  const nuevas = await subirFotos(rutas);
  const existentes: string[] = [zap.foto, ...(zap.fotos ?? [])].filter(Boolean);
  const galeria = [...new Set([...existentes, ...nuevas])];
  const body: any = { fotos: galeria };
  if (principal || !zap.foto) body.foto = nuevas[0];
  await api('PUT', `/zapatos/${zapatoId}`, body);
  return { zapato: zap.nombre, subidas: nuevas, fotoPrincipal: body.foto ?? zap.foto, totalFotos: galeria.length };
}));

server.registerTool('subir_foto_desde_url', {
  title: 'Subir imagen desde una URL a un zapato',
  description: 'Descarga una imagen (https) —por ejemplo un banner generado con IA— y la agrega a la galería de un zapato. Si `principal` es true pasa a ser la foto principal. Máx. 20 MB.' + CONFIRMAR,
  inputSchema: {
    zapatoId: z.string(),
    url: z.string().url().refine((u) => u.startsWith('https://'), 'Solo https'),
    principal: z.boolean().default(false),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
}, tool(async ({ zapatoId, url, principal }: { zapatoId: string; url: string; principal: boolean }) => {
  const res = await fetch(url).catch(() => { throw new Error(`No se pudo descargar ${url}`); });
  if (!res.ok) throw new Error(`Descarga fallida (${res.status}) de ${url}`);
  const tipo = res.headers.get('content-type') ?? '';
  if (!tipo.startsWith('image/')) throw new Error(`La URL no es una imagen (content-type: ${tipo || 'desconocido'}).`);
  const datos = Buffer.from(await res.arrayBuffer());
  if (datos.length > 20 * 1024 * 1024) throw new Error('La imagen pesa más de 20 MB.');
  const ext = tipo.includes('png') ? '.png' : tipo.includes('webp') ? '.webp' : tipo.includes('heic') ? '.heic' : '.jpg';
  const tmp = path.join(os.tmpdir(), `zap-dl-${randomUUID()}${ext}`);
  await fsp.writeFile(tmp, datos);
  try {
    const zap = await api('GET', `/zapatos/${zapatoId}`);
    const [subida] = await subirFotos([tmp]);
    const existentes: string[] = [zap.foto, ...(zap.fotos ?? [])].filter(Boolean);
    const galeria = [...new Set([...existentes, subida])];
    const body: any = { fotos: galeria };
    if (principal || !zap.foto) body.foto = subida;
    await api('PUT', `/zapatos/${zapatoId}`, body);
    return { zapato: zap.nombre, subida, fotoPrincipal: body.foto ?? zap.foto, totalFotos: galeria.length };
  } finally {
    await fsp.rm(tmp, { force: true });
  }
}));

server.registerTool('reemplazar_fotos_zapato', {
  title: 'Reemplazar las fotos de un zapato (con respaldo de originales)',
  description: 'Reemplaza TODO el carrusel de un zapato por fotos nuevas. `fotos` es una lista ordenada: cada elemento es una ruta absoluta de la Mac o una URL https (p. ej. imágenes generadas con IA). La foto n.º `principal` (desde 1) queda como principal. ANTES respalda las fotos actuales en la Mac (~/Pictures/Zapateria-Originales/<producto>/, archivos ORIGINAL-… y LEEME-originales.json = la bandera); si el respaldo falla no se cambia nada. Los archivos originales siguen en el servidor. Las fotos actuales salen del carrusel.' + CONFIRMAR,
  inputSchema: {
    zapatoId: z.string(),
    fotos: z.array(z.string()).min(1).max(12).describe('Rutas locales o URLs https, en orden'),
    principal: z.number().int().min(1).default(1).describe('Posición (desde 1) de la foto principal'),
  },
  annotations: BORRADO,
}, tool(async ({ zapatoId, fotos, principal }: { zapatoId: string; fotos: string[]; principal: number }) => {
  if (principal > fotos.length) throw new Error(`principal=${principal} pero solo hay ${fotos.length} fotos nuevas.`);
  const zap = await api('GET', `/zapatos/${zapatoId}`);
  const respaldo = await respaldarOriginales(zap, API_URL);
  const nuevas: string[] = [];
  for (const f of fotos) {
    if (f.startsWith('https://')) {
      const tmp = await descargarImagenATemp(f);
      try { nuevas.push(...(await subirFotos([tmp]))); } finally { await fsp.rm(tmp, { force: true }); }
    } else {
      nuevas.push(...(await subirFotos([f])));
    }
  }
  const foto = nuevas[principal - 1];
  const galeria = [foto, ...nuevas.filter((_, i) => i !== principal - 1)];
  await api('PUT', `/zapatos/${zapatoId}`, { foto, fotos: galeria });
  return {
    zapato: `${zap.nombre} ${zap.modelo}`,
    carrusel: galeria,
    fotoPrincipal: foto,
    respaldo: { carpeta: respaldo.carpeta, archivos: respaldo.archivos },
  };
}));

// ── Catálogo ────────────────────────────────────────────────────────────────────
server.registerTool('listar_zapatos', {
  title: 'Listar zapatos',
  description: 'Lista compacta del catálogo: id, código, nombre, modelo, precio, rango de tallas, categoría, marca, colores, número de fotos y stock total. Filtra por texto (nombre/modelo/código), categoría o marca.',
  inputSchema: {
    texto: z.string().optional(),
    categoria: z.string().optional().describe('Nombre o id'),
    marca: z.string().optional().describe('Nombre o id'),
  },
  annotations: LECTURA,
}, tool(async ({ texto, categoria, marca }: { texto?: string; categoria?: string; marca?: string }) => {
  const [zs, stock] = await Promise.all([api<any[]>('GET', '/zapatos'), mapaStock()]);
  const catId = await resolverNombre('categorias', categoria);
  const marcaId = await resolverNombre('marcas', marca);
  const t = texto ? norm(texto) : '';
  return zs
    .filter((z) => !catId || z.categoriaId === catId)
    .filter((z) => !marcaId || z.marcaId === marcaId)
    .filter((z) => !t || [z.nombre, z.modelo, z.codigoBarras].some((s) => norm(String(s ?? '')).includes(t)))
    .map((z) => resumenZapato(z, stock));
}));

server.registerTool('ver_zapato', {
  title: 'Ver un zapato',
  description: 'Detalle completo de un zapato (por id o código de barras): datos, colores, rangos de precio, fotos e inventario por color y talla.',
  inputSchema: { id: z.string().optional(), codigoBarras: z.string().optional() },
  annotations: LECTURA,
}, tool(async (ref: { id?: string; codigoBarras?: string }) => {
  const zap = await resolverZapato(ref);
  const inv: any[] = await api('GET', `/inventario/zapato/${zap.id}`);
  return { ...zap, inventario: tablaInventario(inv) };
}));

function tablaInventario(inv: any[]) {
  const por: Record<string, Record<string, number>> = {};
  for (const i of inv) {
    const c = i.color?.nombre ?? '(sin color)';
    (por[c] ??= {})[String(Number(i.talla))] = Number(i.cantidad);
  }
  return por;
}

server.registerTool('escanear_codigo', {
  title: 'Escanear código de barras',
  description: 'Busca un zapato por código de barras (exacto o por patrón de marca) y detecta la talla si el código la incluye.',
  inputSchema: { codigo: z.string() },
  annotations: LECTURA,
}, tool(async ({ codigo }: { codigo: string }) => api('GET', `/zapatos/escanear/${encodeURIComponent(codigo)}`)));

const rangoSchema = z.object({
  medidaInicio: z.number().min(0), medidaFin: z.number().min(0),
  precioCompra: z.number().min(0), precioPublico: z.number().min(0),
});

server.registerTool('crear_zapato', {
  title: 'Crear zapato',
  description: 'Crea un zapato nuevo. `colores`, `categoria`, `marca` e `inversionista` aceptan nombre o id. `rutasFotos` (opcional) son rutas de la Mac: se suben y la primera queda como foto principal. Después usa generar_tallas o cargar_inventario para el stock.' + CONFIRMAR,
  inputSchema: {
    codigoBarras: z.string().min(1),
    nombre: z.string().min(1),
    modelo: z.string().min(1),
    precioCompra: z.number().min(0),
    precioPublico: z.number().min(0),
    medidaInicio: z.number().min(0).describe('Talla mínima, ej. 22'),
    medidaFin: z.number().min(0).describe('Talla máxima, ej. 27'),
    colores: z.array(z.string()).min(1),
    inversionista: z.string().describe('Nombre o id del inversionista (obligatorio en el backend)'),
    categoria: z.string().optional(),
    marca: z.string().optional(),
    horma: z.enum(['NORMAL', 'REDUCIDO', 'AMPLIO']).optional(),
    precioRangos: z.array(rangoSchema).optional(),
    rutasFotos: z.array(z.string()).max(10).optional(),
  },
  annotations: ESCRITURA,
}, tool(async (a: any) => {
  const colorIds = [...new Set(await Promise.all(a.colores.map(async (c: string) => (await resolverColor(c)).id)))];
  const inversionistaId = await resolverNombre('inversionistas', a.inversionista);
  const categoriaId = await resolverNombre('categorias', a.categoria);
  const marcaId = await resolverNombre('marcas', a.marca);
  const fotos = a.rutasFotos?.length ? await subirFotos(a.rutasFotos) : [];
  const body: any = {
    codigoBarras: a.codigoBarras, nombre: a.nombre, modelo: a.modelo,
    precioCompra: a.precioCompra, precioPublico: a.precioPublico,
    medidaInicio: a.medidaInicio, medidaFin: a.medidaFin,
    colorIds, inversionistaId,
    foto: fotos[0] ?? '',
    ...(fotos.length ? { fotos } : {}),
    ...(categoriaId ? { categoriaId } : {}),
    ...(marcaId ? { marcaId } : {}),
    ...(a.horma ? { horma: a.horma } : {}),
    ...(a.precioRangos ? { precioRangos: a.precioRangos } : {}),
  };
  const creado = await api('POST', '/zapatos', body);
  return { creado: { id: creado.id, nombre: creado.nombre }, fotosSubidas: fotos.length, siguientePaso: 'generar_tallas o cargar_inventario' };
}));

server.registerTool('actualizar_zapato', {
  title: 'Actualizar zapato',
  description: 'Modifica campos de un zapato (solo los que envíes). `colores` REEMPLAZA todos los colores; `precioRangos` REEMPLAZA todos los rangos (envía [] para quitarlos).' + CONFIRMAR,
  inputSchema: {
    id: z.string(),
    codigoBarras: z.string().optional(), nombre: z.string().optional(), modelo: z.string().optional(),
    precioCompra: z.number().min(0).optional(), precioPublico: z.number().min(0).optional(),
    medidaInicio: z.number().min(0).optional(), medidaFin: z.number().min(0).optional(),
    colores: z.array(z.string()).optional(),
    categoria: z.string().optional(), marca: z.string().optional(), inversionista: z.string().optional(),
    horma: z.enum(['NORMAL', 'REDUCIDO', 'AMPLIO']).optional(),
    precioRangos: z.array(rangoSchema).optional(),
  },
  annotations: ESCRITURA,
}, tool(async ({ id, colores, categoria, marca, inversionista, ...resto }: any) => {
  const body: any = { ...resto };
  if (colores) body.colorIds = await Promise.all(colores.map(async (c: string) => (await resolverColor(c)).id));
  if (categoria) body.categoriaId = await resolverNombre('categorias', categoria);
  if (marca) body.marcaId = await resolverNombre('marcas', marca);
  if (inversionista) body.inversionistaId = await resolverNombre('inversionistas', inversionista);
  const r = await api('PUT', `/zapatos/${id}`, body);
  return { actualizado: { id: r.id, nombre: r.nombre } };
}));

server.registerTool('eliminar_zapato', {
  title: 'Eliminar zapato',
  description: 'Elimina un zapato y sus fotos del disco. IRREVERSIBLE.' + CONFIRMAR,
  inputSchema: { id: z.string() },
  annotations: BORRADO,
}, tool(async ({ id }: { id: string }) => { await api('DELETE', `/zapatos/${id}`); return { eliminado: id }; }));

server.registerTool('fusionar_zapatos', {
  title: 'Fusionar zapatos duplicados',
  description: 'Mueve inventario, ventas y fotos del duplicado al zapato original y borra el duplicado. IRREVERSIBLE.' + CONFIRMAR,
  inputSchema: { id: z.string().describe('Zapato que se conserva'), duplicadoId: z.string().describe('Zapato que se elimina') },
  annotations: BORRADO,
}, tool(async ({ id, duplicadoId }: { id: string; duplicadoId: string }) => api('POST', `/zapatos/${id}/merge/${duplicadoId}`)));

// ── Colores, categorías, marcas, inversionistas ─────────────────────────────────
server.registerTool('listar_colores', {
  title: 'Listar colores', description: 'Todos los colores (sólidos y combinados).', inputSchema: {}, annotations: LECTURA,
}, tool(async () => api('GET', '/colores')));

server.registerTool('crear_color', {
  title: 'Crear color',
  description: 'Crea un color. Sólido: nombre + hexadecimal (ej. #000000). Combinado: nombre + colorPrimario + colorSecundario (hex), se marca isCombo automáticamente.',
  inputSchema: {
    nombre: z.string().min(1),
    hexadecimal: z.string().optional(),
    colorPrimario: z.string().optional(),
    colorSecundario: z.string().optional(),
  },
  annotations: ESCRITURA,
}, tool(async ({ nombre, hexadecimal, colorPrimario, colorSecundario }: any) => {
  const combo = !!(colorPrimario || colorSecundario);
  if (combo && !(colorPrimario && colorSecundario)) throw new Error('Un color combinado necesita colorPrimario y colorSecundario.');
  if (!combo && !hexadecimal) throw new Error('Un color sólido necesita hexadecimal.');
  return api('POST', '/colores', combo
    ? { nombre, isCombo: true, primaryColor: colorPrimario, secondaryColor: colorSecundario }
    : { nombre, hexadecimal });
}));

server.registerTool('actualizar_color', {
  title: 'Actualizar color', description: 'Cambia nombre o colores de un color.',
  inputSchema: {
    id: z.string(), nombre: z.string().optional(), hexadecimal: z.string().optional(),
    isCombo: z.boolean().optional(), colorPrimario: z.string().optional(), colorSecundario: z.string().optional(),
  },
  annotations: ESCRITURA,
}, tool(async ({ id, colorPrimario, colorSecundario, ...r }: any) =>
  api('PUT', `/colores/${id}`, { ...r, ...(colorPrimario ? { primaryColor: colorPrimario } : {}), ...(colorSecundario ? { secondaryColor: colorSecundario } : {}) })));

server.registerTool('eliminar_color', {
  title: 'Eliminar color', description: 'Elimina un color.' + CONFIRMAR, inputSchema: { id: z.string() }, annotations: BORRADO,
}, tool(async ({ id }: { id: string }) => { await api('DELETE', `/colores/${id}`); return { eliminado: id }; }));

for (const [ruta, singular, plural] of [['categorias', 'categoría', 'categorías'], ['marcas', 'marca', 'marcas']] as const) {
  server.registerTool(`listar_${ruta}`, {
    title: `Listar ${plural}`, description: `Todas las ${plural}.`, inputSchema: {}, annotations: LECTURA,
  }, tool(async () => api('GET', `/${ruta}`)));
  server.registerTool(`crear_${singular === 'categoría' ? 'categoria' : 'marca'}`, {
    title: `Crear ${singular}`, description: `Crea una ${singular}.`,
    inputSchema: { nombre: z.string().min(1), activo: z.boolean().optional() }, annotations: ESCRITURA,
  }, tool(async (b: any) => api('POST', `/${ruta}`, b)));
  server.registerTool(`actualizar_${singular === 'categoría' ? 'categoria' : 'marca'}`, {
    title: `Actualizar ${singular}`, description: `Cambia nombre o estado de una ${singular}.`,
    inputSchema: { id: z.string(), nombre: z.string().optional(), activo: z.boolean().optional() }, annotations: ESCRITURA,
  }, tool(async ({ id, ...b }: any) => api('PUT', `/${ruta}/${id}`, b)));
  server.registerTool(`eliminar_${singular === 'categoría' ? 'categoria' : 'marca'}`, {
    title: `Eliminar ${singular}`, description: `Elimina una ${singular}.` + CONFIRMAR, inputSchema: { id: z.string() }, annotations: BORRADO,
  }, tool(async ({ id }: { id: string }) => { await api('DELETE', `/${ruta}/${id}`); return { eliminado: id }; }));
}

server.registerTool('listar_inversionistas', {
  title: 'Listar inversionistas', description: 'Socios de consignación (con si tienen terminal de tarjeta).', inputSchema: {}, annotations: LECTURA,
}, tool(async () => api('GET', '/inversionistas')));

server.registerTool('crear_inversionista', {
  title: 'Crear inversionista', description: 'Crea un socio de consignación.',
  inputSchema: { nombre: z.string().min(1), telefono: z.string().optional(), email: z.string().email().optional(), activo: z.boolean().optional(), tieneTerminal: z.boolean().optional() },
  annotations: ESCRITURA,
}, tool(async (b: any) => api('POST', '/inversionistas', b)));

server.registerTool('actualizar_inversionista', {
  title: 'Actualizar inversionista', description: 'Cambia datos de un inversionista.',
  inputSchema: { id: z.string(), nombre: z.string().optional(), telefono: z.string().optional(), email: z.string().email().optional(), activo: z.boolean().optional(), tieneTerminal: z.boolean().optional() },
  annotations: ESCRITURA,
}, tool(async ({ id, ...b }: any) => api('PUT', `/inversionistas/${id}`, b)));

server.registerTool('eliminar_inversionista', {
  title: 'Eliminar inversionista', description: 'Elimina un inversionista.' + CONFIRMAR, inputSchema: { id: z.string() }, annotations: BORRADO,
}, tool(async ({ id }: { id: string }) => { await api('DELETE', `/inversionistas/${id}`); return { eliminado: id }; }));

// ── Inventario ──────────────────────────────────────────────────────────────────
server.registerTool('ver_inventario', {
  title: 'Ver inventario de un zapato', description: 'Tabla color × talla con cantidades.',
  inputSchema: { zapatoId: z.string() }, annotations: LECTURA,
}, tool(async ({ zapatoId }: { zapatoId: string }) => tablaInventario(await api('GET', `/inventario/zapato/${zapatoId}`))));

server.registerTool('cargar_inventario', {
  title: 'Cargar inventario (cantidades absolutas)',
  description: 'FIJA la cantidad de cada talla indicada (no suma). Ejemplo de filas: [{color:"Negro", tallas:{"23":2,"23.5":1}}]. Avisa si alguna talla cae fuera del rango del zapato.' + CONFIRMAR,
  inputSchema: {
    zapatoId: z.string(),
    filas: z.array(z.object({ color: z.string(), tallas: z.record(z.string(), z.number().int().min(0)) })).min(1),
  },
  annotations: ESCRITURA,
}, tool(async ({ zapatoId, filas }: { zapatoId: string; filas: { color: string; tallas: Record<string, number> }[] }) => {
  const zap = await api('GET', `/zapatos/${zapatoId}`);
  const items: any[] = [];
  const avisos: string[] = [];
  for (const f of filas) {
    const c = await resolverColor(f.color);
    if (!(zap.colores ?? []).some((zc: any) => zc.color?.id === c.id)) avisos.push(`El color "${c.nombre}" no está asignado al zapato (usa actualizar_zapato).`);
    for (const [t, cantidad] of Object.entries(f.tallas)) {
      const talla = Number(t);
      if (Number.isNaN(talla)) throw new Error(`Talla inválida: "${t}"`);
      if (talla < Number(zap.medidaInicio) || talla > Number(zap.medidaFin)) avisos.push(`Talla ${talla} fuera del rango ${zap.medidaInicio}–${zap.medidaFin}.`);
      items.push({ zapatoId, colorId: c.id, talla, cantidad });
    }
  }
  await api('POST', '/inventario/bulk', { items });
  return { filasGuardadas: items.length, avisos };
}));

server.registerTool('generar_tallas', {
  title: 'Generar todas las tallas del rango',
  description: 'Crea una fila de inventario por cada talla del rango del zapato (medidaInicio–medidaFin, cada `paso`) para un color, todas con la misma cantidad (0 por defecto = solo dar de alta las tallas). Fija cantidades absolutas.' + CONFIRMAR,
  inputSchema: {
    zapatoId: z.string(), color: z.string(),
    cantidad: z.number().int().min(0).default(0),
    paso: z.number().positive().default(0.5).describe('0.5 = medias tallas, 1 = solo enteras'),
  },
  annotations: ESCRITURA,
}, tool(async ({ zapatoId, color, cantidad, paso }: { zapatoId: string; color: string; cantidad: number; paso: number }) => {
  const zap = await api('GET', `/zapatos/${zapatoId}`);
  const c = await resolverColor(color);
  const tallas = tallasDelRango(Number(zap.medidaInicio), Number(zap.medidaFin), paso);
  await api('POST', '/inventario/bulk', { items: tallas.map((talla) => ({ zapatoId, colorId: c.id, talla, cantidad })) });
  return { zapato: zap.nombre, color: c.nombre, tallas, cantidadCadaUna: cantidad };
}));

server.registerTool('ajustar_inventario', {
  title: 'Sumar o restar stock',
  description: 'Suma (delta positivo) o resta (negativo) piezas a una talla/color; no baja de 0.' + CONFIRMAR,
  inputSchema: { zapatoId: z.string(), color: z.string(), talla: z.number().min(0), delta: z.number().int().min(-1000).max(1000) },
  annotations: ESCRITURA,
}, tool(async ({ zapatoId, color, talla, delta }: any) => {
  const c = await resolverColor(color);
  return api('POST', '/inventario/increment', { zapatoId, colorId: c.id, talla, delta });
}));

// ── Ventas ──────────────────────────────────────────────────────────────────────
const itemVenta = z.object({
  zapatoId: z.string().optional(), codigoBarras: z.string().optional(),
  color: z.string().describe('Nombre o id'), talla: z.number().min(0),
  cantidad: z.number().int().min(1).default(1),
  precioUnitario: z.number().min(0).optional().describe('Si se omite, se usa el precio público de esa talla'),
});

/** Convierte items amigables a VentaItemDto verificando stock. */
async function armarItems(items: z.infer<typeof itemVenta>[], verificarStock: boolean) {
  const out: any[] = [];
  for (const it of items) {
    const zap = await resolverZapato({ id: it.zapatoId, codigoBarras: it.codigoBarras });
    const c = await resolverColor(it.color);
    if (verificarStock) {
      const inv: any[] = await api('GET', `/inventario/zapato/${zap.id}`);
      const fila = inv.find((i) => i.colorId === c.id && Number(i.talla) === it.talla);
      const hay = fila ? Number(fila.cantidad) : 0;
      if (hay < it.cantidad) throw new Error(`Sin stock: ${zap.nombre} ${c.nombre} talla ${it.talla} (hay ${hay}, piden ${it.cantidad}).`);
    }
    out.push({
      zapatoId: zap.id, colorId: c.id, talla: it.talla, cantidad: it.cantidad,
      precioUnitario: it.precioUnitario ?? precioParaTalla(zap, it.talla),
      ...(zap.inversionistaId ? { inversionistaId: zap.inversionistaId } : {}),
    });
  }
  return out;
}

server.registerTool('registrar_venta', {
  title: 'Registrar venta',
  description: 'Registra una venta y descuenta inventario. Verifica stock antes. El folio se genera solo (V-<timestamp>). Con metodoPago "MIXTO" indica montoTarjeta. Resume la venta y el total a Mario y pide confirmación antes de ejecutarla.',
  inputSchema: {
    items: z.array(itemVenta).min(1),
    tipoPrecio: z.enum(['PUBLICO', 'MAYORISTA', 'INVERSIONISTA']).default('PUBLICO'),
    metodoPago: z.enum(['EFECTIVO', 'TARJETA', 'MIXTO']).default('EFECTIVO'),
    montoTarjeta: z.number().min(0).optional(),
    inversionista: z.string().optional().describe('Nombre o id (si la venta es de un inversionista)'),
  },
  annotations: ESCRITURA,
}, tool(async (a: any) => {
  const items = await armarItems(a.items, true);
  const inversionistaId = await resolverNombre('inversionistas', a.inversionista);
  const venta = await api('POST', '/ventas', {
    folio: `V-${Date.now()}`, tipoPrecio: a.tipoPrecio, metodoPago: a.metodoPago,
    ...(a.montoTarjeta !== undefined ? { montoTarjeta: a.montoTarjeta } : {}),
    ...(inversionistaId ? { inversionistaId } : {}), items,
  });
  return { folio: venta.folio, total: Number(venta.total), id: venta.id };
}));

server.registerTool('listar_ventas', {
  title: 'Listar ventas', description: 'Ventas paginadas, más recientes primero.',
  inputSchema: { page: z.number().int().min(1).default(1), limit: z.number().int().min(1).max(100).default(20) }, annotations: LECTURA,
}, tool(async ({ page, limit }: { page: number; limit: number }) => api('GET', `/ventas?page=${page}&limit=${limit}`)));

server.registerTool('ver_venta', {
  title: 'Ver venta', description: 'Detalle de una venta.', inputSchema: { id: z.string() }, annotations: LECTURA,
}, tool(async ({ id }: { id: string }) => api('GET', `/ventas/${id}`)));

server.registerTool('eliminar_venta', {
  title: 'Eliminar venta', description: 'Elimina una venta (verifica en ver_venta si el stock se devuelve). IRREVERSIBLE.' + CONFIRMAR,
  inputSchema: { id: z.string() }, annotations: BORRADO,
}, tool(async ({ id }: { id: string }) => { await api('DELETE', `/ventas/${id}`); return { eliminada: id }; }));

server.registerTool('cierre_caja', {
  title: 'Cierre de caja', description: 'Reporte de ventas por inversionista y método de pago en un rango de fechas (YYYY-MM-DD).',
  inputSchema: { fechaInicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), fechaFin: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }, annotations: LECTURA,
}, tool(async ({ fechaInicio, fechaFin }: any) => api('GET', `/ventas/reporte/cierre-caja?fechaInicio=${fechaInicio}&fechaFin=${fechaFin}`)));

// ── Apartados ───────────────────────────────────────────────────────────────────
server.registerTool('listar_apartados', {
  title: 'Listar apartados', description: 'Apartados (layaway), opcionalmente por estado.',
  inputSchema: { estado: z.enum(['ACTIVO', 'ENTREGADO', 'CANCELADO']).optional(), page: z.number().int().min(1).default(1), limit: z.number().int().min(1).max(100).default(20) },
  annotations: LECTURA,
}, tool(async ({ estado, page, limit }: any) => api('GET', `/apartados?page=${page}&limit=${limit}${estado ? `&estado=${estado}` : ''}`)));

server.registerTool('ver_apartado', {
  title: 'Ver apartado', description: 'Detalle de un apartado con abonos y saldo.', inputSchema: { id: z.string() }, annotations: LECTURA,
}, tool(async ({ id }: { id: string }) => api('GET', `/apartados/${id}`)));

server.registerTool('crear_apartado', {
  title: 'Crear apartado',
  description: 'Crea un apartado: descuenta inventario (verifica stock). Teléfono de 10 dígitos opcional. Con abonoInicial registra el primer pago.' + CONFIRMAR,
  inputSchema: {
    clienteNombre: z.string().min(1), clienteTelefono: z.string().optional(),
    items: z.array(itemVenta).min(1),
    tipoPrecio: z.enum(['PUBLICO', 'MAYORISTA', 'INVERSIONISTA']).default('PUBLICO'),
    abonoInicial: z.object({ monto: z.number().min(0.01), metodoPago: z.enum(['EFECTIVO', 'TARJETA']) }).optional(),
  },
  annotations: ESCRITURA,
}, tool(async (a: any) => {
  const items = await armarItems(a.items, true);
  return api('POST', '/apartados', {
    folio: `A-${Date.now()}`, clienteNombre: a.clienteNombre,
    ...(a.clienteTelefono ? { clienteTelefono: a.clienteTelefono } : {}),
    tipoPrecio: a.tipoPrecio, items, ...(a.abonoInicial ? { abonoInicial: a.abonoInicial } : {}),
  });
}));

server.registerTool('registrar_abono', {
  title: 'Registrar abono', description: 'Agrega un pago a un apartado.' + CONFIRMAR,
  inputSchema: { id: z.string(), monto: z.number().min(0.01), metodoPago: z.enum(['EFECTIVO', 'TARJETA']) }, annotations: ESCRITURA,
}, tool(async ({ id, monto, metodoPago }: any) => api('POST', `/apartados/${id}/abonos`, { monto, metodoPago })));

server.registerTool('entregar_apartado', {
  title: 'Entregar apartado', description: 'Entrega el apartado (exige saldo 0) y genera la venta.' + CONFIRMAR,
  inputSchema: { id: z.string() }, annotations: ESCRITURA,
}, tool(async ({ id }: { id: string }) => api('POST', `/apartados/${id}/entregar`)));

server.registerTool('cancelar_apartado', {
  title: 'Cancelar apartado', description: 'Cancela el apartado y devuelve el stock.' + CONFIRMAR,
  inputSchema: { id: z.string() }, annotations: BORRADO,
}, tool(async ({ id }: { id: string }) => api('POST', `/apartados/${id}/cancelar`)));

// ── Auditoría ───────────────────────────────────────────────────────────────────
server.registerTool('auditar_productos', {
  title: 'Auditar productos',
  description: 'Revisa todo el catálogo y dice a qué productos les falta qué: fotos, colores, categoría, marca, precios incoherentes, inventario o tallas faltantes, y los que llevan mucho tiempo sin actualizarse. Devuelve resumen por tipo de problema y lista por zapato.',
  inputSchema: {
    soloConProblemas: z.boolean().default(true),
    diasObsoleto: z.number().int().positive().default(90).describe('Días sin cambios para marcar "desactualizado"'),
  },
  annotations: LECTURA,
}, tool(async ({ soloConProblemas, diasObsoleto }: { soloConProblemas: boolean; diasObsoleto: number }) => {
  const [zs, inv] = await Promise.all([api<any[]>('GET', '/zapatos'), api<any[]>('GET', '/inventario')]);
  const resumen: Record<string, number> = {};
  const zapatos = zs.map((z) => {
    const problemas = auditarZapato(z, inv, diasObsoleto);
    for (const p of problemas) resumen[p.codigo] = (resumen[p.codigo] ?? 0) + 1;
    return { id: z.id, codigoBarras: z.codigoBarras, nombre: z.nombre, modelo: z.modelo, problemas };
  });
  const lista = zapatos.filter((z) => !soloConProblemas || z.problemas.length > 0).sort((a, b) => b.problemas.length - a.problemas.length);
  return {
    totalZapatos: zs.length,
    conProblemas: zapatos.filter((z) => z.problemas.length > 0).length,
    completos: zapatos.filter((z) => z.problemas.length === 0).length,
    resumenPorProblema: Object.fromEntries(Object.entries(resumen).sort((a, b) => b[1] - a[1])),
    zapatos: lista,
  };
}));

server.registerTool('resumen_tienda', {
  title: 'Resumen de la tienda',
  description: 'Totales: zapatos, pares en stock, ventas y total vendido de hoy, apartados activos.',
  inputSchema: {}, annotations: LECTURA,
}, tool(async () => {
  const hoy = new Date().toLocaleDateString('en-CA');
  const [zs, stock, cierre, apartados] = await Promise.all([
    api<any[]>('GET', '/zapatos'), mapaStock(),
    api<any>('GET', `/ventas/reporte/cierre-caja?fechaInicio=${hoy}&fechaFin=${hoy}`).catch((e) => ({ error: String(e.message) })),
    api<any>('GET', '/apartados?estado=ACTIVO&page=1&limit=1').catch(() => null),
  ]);
  return {
    zapatos: zs.length,
    paresEnStock: [...stock.values()].reduce((s, n) => s + n, 0),
    sinStock: zs.filter((z) => (stock.get(z.id) ?? 0) === 0).length,
    cierreHoy: Array.isArray(cierre)
      ? cierre.map((d: any) => ({
          fecha: d.fecha, totalDia: d.totalDia, totalEfectivo: d.totalEfectivo, totalTarjeta: d.totalTarjeta,
          porInversionista: (d.inversionistas ?? []).map((i: any) => ({ nombre: i.nombre, piezas: i.totalItems, total: i.total })),
        }))
      : cierre,
    apartadosActivos: apartados?.total ?? apartados?.meta?.total ?? apartados,
  };
}));

await server.connect(new StdioServerTransport());
