import { escapar, marco } from '../correo/plantillas';

export interface DatosAviso {
  titulo: string;
  grupo: string;
  grupoUrl: string;
  publicacionUrl: string;
  texto: string;
  /** Página para responder «ya lo compartí» o saltar. */
  responderUrl: string;
}

const boton = (url: string, texto: string, color = '#1e56b8') =>
  `<p><a href="${escapar(url)}" style="display:block;background:${color};color:#fff;padding:14px;border-radius:8px;text-align:center;text-decoration:none;font-weight:600">${escapar(texto)}</a></p>`;

const pasos = (d: DatosAviso) =>
  `<ol><li>Abre tu publicación.</li><li>Pulsa <b>Compartir</b> → <b>Grupo</b>, con el perfil de la zapatería.</li><li>Elige <b>${escapar(d.grupo)}</b> y pulsa <b>Publicar</b>.</li></ol>`;

export function correoAviso(d: DatosAviso): string {
  return marco(
    `Toca compartir en ${d.grupo}`,
    `<p><b>${escapar(d.titulo)}</b></p>${pasos(d)}
${boton(d.publicacionUrl, '1. Abrir mi publicación')}
${boton(d.responderUrl, '2. Ya lo compartí (o saltarlo)', '#2e7d32')}`,
  );
}

const documento = (cuerpo: string) =>
  `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Compartir en grupos</title><body style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;padding:20px;color:#14213d">${cuerpo}</body></html>`;

const formulario = (accion: string, texto: string, color: string) =>
  `<form method="post" action="${escapar(accion)}"><button style="width:100%;background:${color};color:#fff;border:0;padding:14px;border-radius:8px;font-size:16px;margin-top:10px">${escapar(texto)}</button></form>`;

export function paginaAviso(d: DatosAviso, token: string): string {
  return documento(`<h2>${escapar(d.grupo)}</h2><p><b>${escapar(d.titulo)}</b></p>${pasos(d)}
${boton(d.publicacionUrl, 'Abrir mi publicación')}
${formulario(`${token}/compartido`, 'Ya lo compartí', '#2e7d32')}
${formulario(`${token}/saltado`, 'Saltar este grupo', '#6b7280')}
<details style="margin-top:20px"><summary>Si no aparece «Compartir en grupo»</summary>
<textarea id="t" readonly rows="8" style="width:100%">${escapar(d.texto)}</textarea>
<button style="width:100%;padding:12px" onclick="navigator.clipboard.writeText(document.getElementById('t').value).then(()=>location.href=${escapar(JSON.stringify(d.grupoUrl))})">Copiar y abrir el grupo</button></details>`);
}

export const paginaMensaje = (texto: string) =>
  documento(`<h2>${escapar(texto)}</h2><p>Ya puedes cerrar esta página.</p>`);
