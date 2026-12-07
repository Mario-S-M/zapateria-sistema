import { resumirTallas } from '../publicacion/ficha';
import { Criterios, Opcion, Resultado } from './catalogo';

/** Lo que el bot le manda al cliente, en orden. */
export type Salida =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'foto'; texto: string; mediaUrl: string }
  | {
      tipo: 'botones';
      texto: string;
      botones: { titulo: string; id: string }[];
    };

/** Prefijo del identificador de un botón «quiero este calzado». */
export const PREFIJO_OPCION = 'opc:';

const NOMBRES: Record<
  string,
  { singular: string; plural: string; femenino: boolean }
> = {
  bota: { singular: 'bota', plural: 'botas', femenino: true },
  'bota de plástico': {
    singular: 'bota de plástico',
    plural: 'botas de plástico',
    femenino: true,
  },
  tenis: { singular: 'tenis', plural: 'tenis', femenino: false },
  sandalia: { singular: 'sandalia', plural: 'sandalias', femenino: true },
  huarache: { singular: 'huarache', plural: 'huaraches', femenino: false },
  pantufla: { singular: 'pantufla', plural: 'pantuflas', femenino: true },
  escolar: {
    singular: 'zapato escolar',
    plural: 'zapatos escolares',
    femenino: false,
  },
  formal: {
    singular: 'calzado de vestir',
    plural: 'calzado de vestir',
    femenino: false,
  },
  casual: {
    singular: 'zapato casual',
    plural: 'zapatos casuales',
    femenino: false,
  },
  deportivo: {
    singular: 'zapato deportivo',
    plural: 'zapatos deportivos',
    femenino: false,
  },
};

/** «negro» → «negra», «negras»…; colores que no cambian se dejan igual. */
export function concordarColor(
  color: string,
  femenino: boolean,
  plural: boolean,
): string {
  let c = color.toLowerCase();
  if (femenino && /o$/.test(c)) c = c.replace(/o$/, 'a');
  if (!plural) return c;
  if (/s$/.test(c)) return c;
  return /[aeiouáéíóú]$/.test(c) ? `${c}s` : `${c}es`;
}

/** «bota negra», «botas negras», con la talla si la hay. */
export function describir(c: Criterios, plural = false): string {
  const n = c.tipo ? NOMBRES[c.tipo] : null;
  const nombre = n
    ? plural
      ? n.plural
      : n.singular
    : plural
      ? 'zapatos'
      : 'zapato';
  const color = c.colorTexto
    ? ` ${concordarColor(c.colorTexto, n?.femenino ?? false, plural)}`
    : '';
  const talla = c.talla !== null ? ` en talla ${c.talla}` : '';
  const publico =
    c.publico === 'dama'
      ? ' para dama'
      : c.publico === 'caballero'
        ? ' para caballero'
        : c.publico === 'infantil'
          ? ' para niños'
          : '';
  return `${nombre}${color}${publico}${talla}`;
}

const sinTalla = (c: Criterios): Criterios => ({ ...c, talla: null });
const sinColor = (c: Criterios): Criterios => ({
  ...c,
  color: null,
  colorTexto: null,
});

function introduccion(
  c: Criterios,
  r: Resultado,
  origen: 'texto' | 'foto' | 'modelos',
): string {
  if (origen === 'modelos' && r.nivel === 0) {
    return '¡Tenemos varios modelos con ese nombre! 😊 Mira cuáles 👇';
  }
  if ((r.desde ?? 0) > 0 && r.opciones.length) {
    return 'Claro 😊 Mira otras opciones 👇';
  }
  const foto = origen === 'foto';
  switch (r.nivel) {
    case 0:
      return foto
        ? `¡Gracias por compartir la foto! 📸 Veo ${describir(sinTalla(c))}. ¿Estás buscando algo como esto? Mira lo que tengo:`
        : `¡Claro! Para ${describir(c)} tengo estas opciones 👇`;
    case 1:
      return `No tengo ${describir(c)} por ahora 😕 Pero estos sí los tengo en talla ${c.talla}:`;
    case 2:
      return `En talla ${c.talla} no tengo ${describir(sinTalla(c))}, pero estos sí tengo en otras tallas 👇`;
    case 3:
      return `No tengo ${describir(c)} por ahora 😕 Pero mira lo que tengo en ${describir(sinColor(sinTalla(c)), true)} 👇`;
    default:
      return foto
        ? '¡Gracias por compartir la foto! 📸 No encontré algo parecido en este momento. ¿Me cuentas qué tipo de calzado, color y talla buscas? Con gusto te ayudo 😊'
        : 'Mmm, no encontré algo parecido 🤔 ¿Me cuentas qué tipo de calzado, color y talla buscas?';
  }
}

const pesos = (n: number) => `$${n}`;

/** Un cuadro de WhatsApp por opción: foto, nombre, colores, tallas y precio. */
function descripcionDeOpcion(i: number, o: Opcion, c: Criterios): string {
  const lineas = [
    `${i + 1}️⃣ *${o.titulo}*`,
    o.colores.length ? `Colores: ${o.colores.join(', ')}` : '',
    o.conTalla && c.talla !== null
      ? `✅ Sí tengo talla ${c.talla}`
      : `Tallas: ${resumirTallas(o.tallas)}`,
    `Precio: ${pesos(o.precio)}`,
  ];
  return lineas.filter(Boolean).join('\n');
}

/**
 * Arma el mensaje de introducción, una foto por opción y los botones para elegir.
 * `urlFoto` convierte la ruta guardada del calzado en una dirección pública.
 */
export function salidasDeOpciones(
  c: Criterios,
  r: Resultado,
  origen: 'texto' | 'foto' | 'modelos',
  urlFoto: (ruta: string) => string,
): Salida[] {
  const salidas: Salida[] = [
    { tipo: 'texto', texto: introduccion(c, r, origen) },
  ];
  if (r.nivel === -1 || !r.opciones.length) return salidas;

  r.opciones.forEach((o, i) => {
    const texto = descripcionDeOpcion(i, o, c);
    salidas.push(
      o.foto
        ? { tipo: 'foto', texto, mediaUrl: urlFoto(o.foto) }
        : { tipo: 'texto', texto },
    );
  });

  const mas = r.total - (r.desde ?? 0) - r.opciones.length;
  salidas.push({
    tipo: 'botones',
    texto:
      '¿Cuál te gusta? Toca una opción 👇' +
      (mas > 0
        ? `\nTengo ${mas} más. Si ninguna te convence, escribe «más» y te muestro otras.`
        : ''),
    botones: r.opciones.map((o, i) => ({
      // El número coincide con el de cada foto; así el título nunca se corta.
      titulo: `Quiero la ${i + 1}`,
      id: `${PREFIJO_OPCION}${o.zapatoId}`,
    })),
  });
  return salidas;
}

/** Si el id de un botón es de «quiero este calzado», devuelve el id del calzado. */
export function zapatoDeBoton(payload: string | undefined): string | null {
  if (!payload?.startsWith(PREFIJO_OPCION)) return null;
  const id = payload.slice(PREFIJO_OPCION.length);
  return /^[0-9a-f-]{36}$/i.test(id) ? id : null;
}
