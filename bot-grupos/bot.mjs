// Prepara anuncios en los grupos de Facebook: abre el grupo, escribe el anuncio y lo deja
// listo. Publicar es siempre de una persona: este programa nunca pulsa ese botón.
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { compartidos, cuandoToca, elegir, textoParaGrupo } from './elegir.mjs';

const APP = process.env.APP_URL || 'https://aragorn-system.com';
const PERFIL = join(homedir(), '.zapateria-bot');
const PAGINA = 'Zapatería La Prodigiosa';
const REVISAR_MS = 60 * 1000;

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const hora = (f) => f.toLocaleString('es-MX', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
const decir = (texto) => console.log(`[${hora(new Date())}] ${texto}`);

const navegador = await chromium.launchPersistentContext(PERFIL, {
  channel: 'chrome',
  headless: false,
  viewport: null,
});
navegador.on('close', () => process.exit(0));

// La sesión de la app es la de la persona: se toma de las peticiones de su pestaña.
let autorizacion;
navegador.on('request', (r) => {
  const a = r.headers().authorization;
  if (a && r.url().startsWith(`${APP}/api/`)) autorizacion = a;
});

const app = navegador.pages()[0] ?? (await navegador.newPage());
await app.goto(APP);
const facebook = await navegador.newPage();
await facebook.goto('https://www.facebook.com/');
decir('Inicia sesión en la app y en Facebook, y en Facebook cambia al perfil de la zapatería.');

async function api(ruta, metodo = 'GET') {
  const r = await navegador.request.fetch(`${APP}/api${ruta}`, {
    method: metodo,
    headers: { Authorization: autorizacion },
  });
  if (!r.ok()) throw new Error(`La app respondió ${r.status()}. Vuelve a iniciar sesión en su pestaña.`);
  return metodo === 'GET' ? r.json() : null;
}

/** Escribe el anuncio en el grupo. Devuelve el cuadro abierto, o null si no se pudo. */
async function llenar({ grupo, zapato }) {
  await facebook.bringToFront();
  await facebook.goto(grupo.url);
  await facebook.getByText('Escribe algo...').first().click({ timeout: 30000 });
  const cuadro = facebook.getByRole('dialog').filter({ hasText: 'Crear publicación' }).last();
  await cuadro.locator('[contenteditable=true]').first().click({ timeout: 30000 });
  if (!(await cuadro.innerText()).includes(PAGINA)) {
    decir('Facebook no está en el perfil de la zapatería. Cámbialo; lo intento de nuevo en un minuto.');
    return null;
  }
  await facebook.keyboard.insertText(textoParaGrupo(zapato));
  return cuadro;
}

/** Espera a que la persona publique o cierre el cuadro. true = pulsó «Publicar». */
async function esperarPersona(cuadro) {
  await facebook.evaluate(() => {
    window.__publico = false;
    document.addEventListener(
      'click',
      (e) => {
        const boton = e.target.closest?.('[role=button]');
        const nombre = boton?.getAttribute('aria-label') || boton?.innerText;
        if (e.isTrusted && nombre?.trim() === 'Publicar') window.__publico = true;
      },
      true,
    );
  });
  let publico = false;
  while (await cuadro.isVisible()) {
    publico = await facebook.evaluate(() => window.__publico);
    await esperar(1000);
  }
  return publico || (await facebook.evaluate(() => window.__publico).catch(() => publico));
}

const omitidos = new Set();
let avisado = '';
const avisar = (texto) => {
  if (texto !== avisado) decir((avisado = texto));
};

for (;;) {
  try {
    if (!autorizacion) {
      avisar('Esperando a que inicies sesión en la app…');
      await esperar(5000);
      continue;
    }
    const [grupos, resumen] = await Promise.all([api('/grupos'), api('/publicaciones')]);
    const ahora = new Date();
    const toca = cuandoToca(compartidos(resumen), ahora);
    if (toca > ahora) {
      avisar(`El siguiente anuncio se prepara ${hora(toca)}.`);
      await esperar(REVISAR_MS);
      continue;
    }
    const siguiente = elegir(grupos, resumen, ahora, omitidos);
    if (!siguiente) {
      avisar('No hay un grupo y un calzado disponibles por ahora.');
      await esperar(REVISAR_MS);
      continue;
    }
    const { grupo, zapato } = siguiente;
    decir(`Preparando «${zapato.publicacion.titulo}» en ${grupo.nombre}.`);
    let cuadro;
    try {
      cuadro = await llenar(siguiente);
    } catch {
      decir(`No pude abrir el cuadro en ${grupo.nombre}; lo salto por hoy.`);
      omitidos.add(grupo.id);
      continue;
    }
    if (!cuadro) {
      await esperar(REVISAR_MS);
      continue;
    }
    process.stdout.write('\x07');
    decir('LISTO: revísalo y pulsa «Publicar». Si no lo quieres, cierra el cuadro.');
    if (await esperarPersona(cuadro)) {
      await api(`/publicaciones/${zapato.publicacion.id}/compartido/${grupo.id}`, 'PUT');
      decir(`Marcado en la app como compartido en ${grupo.nombre}.`);
    } else {
      omitidos.add(grupo.id);
      decir('Cerrado sin publicar: no se marca.');
    }
    avisado = '';
  } catch (e) {
    avisar(e.message);
    await esperar(REVISAR_MS);
  }
}
