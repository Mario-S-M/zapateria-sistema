import {
  DIRECCION,
  Ficha,
  precioParaTalla,
  resumirTallas,
} from '../publicacion/ficha';

export const sinAcentos = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

const RELLENO = new Set([
  // A quién va dirigido u ocasión: no son nombre de modelo («zapato de dama para fiesta»).
  'dama',
  'damas',
  'mujer',
  'mujeres',
  'senora',
  'senorita',
  'caballero',
  'caballeros',
  'hombre',
  'hombres',
  'nina',
  'ninas',
  'nino',
  'ninos',
  'infantil',
  'juvenil',
  'joven',
  'adulto',
  'fiesta',
  'fiestas',
  'vestido',
  'vestidos',
  'vestir',
  'boda',
  'elegante',
  'elegantes',
  'graduacion',
  'ayudame',
  'ayuda',
  'busco',
  'necesito',
  'como',
  'usar',
  'algo',
  'hola',
  'buenas',
  'buenos',
  'dias',
  'tardes',
  'noches',
  'quiero',
  'quisiera',
  'me',
  'interesa',
  'la',
  'el',
  'los',
  'las',
  'una',
  'un',
  'de',
  'del',
  'en',
  'con',
  'por',
  'para',
  'que',
  'y',
  'bota',
  'botas',
  'zapato',
  'zapatos',
  'tenis',
  'color',
  'talla',
  'numero',
  'precio',
  'hay',
  'tienen',
  'tiene',
  'cuanto',
  'cuesta',
  'favor',
  'gracias',
  'info',
  'informacion',
]);

export interface Producto {
  id: string;
  nombre: string;
  modelo: string;
}

/** Palabras con las que se busca un modelo (sin relleno, sin la talla). */
export function palabras(texto: string): string[] {
  return sinAcentos(texto)
    .replace(/talla\s*\d+(?:[.,]5)?/g, ' ')
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length >= 2 && !RELLENO.has(p));
}

/** Los modelos que mejor coinciden con lo que escribió el cliente. */
export function buscarModelos(
  texto: string,
  productos: Producto[],
): Producto[] {
  const claves = palabras(texto);
  if (!claves.length) return [];
  const puntos = productos.map((p) => {
    const nombre = palabras(p.nombre);
    const modelo = sinAcentos(p.modelo).split(/[^a-z0-9]+/);
    const acierta = (k: string) =>
      nombre.some((n) => n === k || (k.length >= 4 && n.startsWith(k))) ||
      modelo.includes(k);
    return { p, n: claves.filter(acierta).length };
  });
  const mejor = Math.max(0, ...puntos.map((x) => x.n));
  return mejor ? puntos.filter((x) => x.n === mejor).map((x) => x.p) : [];
}

/** «16 y medio» o «16 1/2» → 16.5, para entender cómo hablan los clientes. */
const aDecimales = (t: string) =>
  t.replace(/(\d{1,2})\s*(?:y\s*)?(?:1\/2|medio)\b/g, '$1.5');

/** Talla escrita por el cliente: «talla 16», «16.5», «16 y medio» o un número suelto razonable. */
export function leerTalla(texto: string, modelo: string): number | null {
  const t = aDecimales(sinAcentos(texto)).replace(',', '.');
  const marcada = /talla\s*(\d{1,2}(?:\.5)?)/.exec(t);
  if (marcada) return Number(marcada[1]);
  const sueltos = [...t.matchAll(/\b(\d{2}(?:\.5)?)\b/g)]
    .map((m) => m[1])
    .filter((n) => n !== sinAcentos(modelo));
  const n = sueltos.map(Number).find((v) => v >= 10 && v <= 45);
  return n ?? null;
}

/** Numeración por rangos: «15 al 17», «de 13 a 15», «18-21». */
export function leerRango(
  texto: string,
  modelo: string,
): { desde: number; hasta: number } | null {
  const t = aDecimales(sinAcentos(texto)).replace(',', '.');
  const m = /\b(\d{2}(?:\.5)?)\s*(?:a|al|hasta|-|–)\s*(\d{2}(?:\.5)?)\b/.exec(
    t,
  );
  if (!m || m[1] === sinAcentos(modelo)) return null;
  const desde = Number(m[1]);
  const hasta = Number(m[2]);
  return desde >= 10 && hasta <= 45 && desde < hasta ? { desde, hasta } : null;
}

/** Color de la ficha que el cliente nombró, o null. */
export function leerColor(texto: string, colores: string[]): string | null {
  const t = sinAcentos(texto);
  return (
    colores.find((c) =>
      sinAcentos(c)
        .split(/[^a-z]+/)
        .some(
          (parte) => parte.length >= 3 && new RegExp(`\\b${parte}\\b`).test(t),
        ),
    ) ?? null
  );
}

const pesos = (n: number) => `$${n}`;

/** «a, b y c» */
const lista = (xs: string[]) =>
  xs.length <= 1
    ? xs.join('')
    : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`;

/** El cliente pide fotos, el catálogo o la página del modelo. */
export const quiereLink = (texto: string) =>
  /\b(fotos?|imagen(es)?|catalogo|pagina|presentacion|link|enlace|video)\b|\bver (las|los|el|la|fotos)\b/.test(
    sinAcentos(texto),
  );

/** Solo se da la dirección cuando el cliente pregunta por ella. */
export const pideUbicacion = (texto: string) =>
  /\b(donde|direccion|ubicacion|ubicados|como llego|como llegar|mapa)\b/.test(
    sinAcentos(texto),
  );

export const UBICACION = `📍 Estamos en ${DIRECCION}. Cuando gustes, será un placer atenderte 😊`;

const esAgradecimiento = (texto: string) =>
  /^(muchas )?(gracias|ok|okay|vale|perfecto|listo|excelente|genial|sale)\W*$/.test(
    sinAcentos(texto).trim(),
  );

/** Numeraciones en 2 o 3 grupos («13 a 15», «15.5 a 17.5»…); null si son pocas para agrupar. */
export function bandas(tallas: number[]): string[] | null {
  if (tallas.length <= 4) return null;
  const grupos = tallas.length >= 9 ? 3 : 2;
  const tam = Math.ceil(tallas.length / grupos);
  const salida: string[] = [];
  for (let i = 0; i < tallas.length; i += tam) {
    const g = tallas.slice(i, i + tam);
    salida.push(g.length > 1 ? `${g[0]} a ${g[g.length - 1]}` : `${g[0]}`);
  }
  return salida;
}

/** Lo que el bot recuerda de la conversación sobre este modelo. */
export interface Memoria {
  color: string | null;
  linkEnviado: boolean;
  /** Última talla que pidió: si ahora cambia de color, se le contesta con esa misma talla. */
  talla?: number | null;
}

export interface Paso {
  texto: string;
  /** true cuando es una pregunta de la conversación guiada (no se redacta con IA). */
  guiada: boolean;
  color: string | null;
  linkEnviado: boolean;
  talla: number | null;
  /** true cuando se confirmó que hay ese número (y color): se puede ofrecer pedirlo. */
  disponible?: boolean;
}

/**
 * Un paso de la conversación: identifica el modelo, pregunta el color, luego la numeración
 * y, con el número, confirma o propone opciones cercanas en vez de solo decir «no hay».
 */
export function pasoConversacion(
  producto: Producto,
  ficha: Ficha,
  rangos: { medidaInicio: number; medidaFin: number; precioPublico: number }[],
  precioBase: number,
  texto: string,
  memoria: Memoria | null,
  pagina: string | null,
): Paso {
  const titulo = `*${producto.nombre} ${producto.modelo}*`.trim();
  const previo: Memoria = memoria ?? {
    color: null,
    linkEnviado: false,
    talla: null,
  };
  const paso = (
    t: string,
    guiada: boolean,
    color: string | null,
    link = false,
    talla: number | null = null,
  ): Paso => ({
    texto: t,
    guiada,
    color,
    linkEnviado: previo.linkEnviado || link,
    talla,
  });

  if (!ficha.stock) {
    return paso(
      `${titulo}\nUy, por ahora se nos agotó este modelo 😕 Pero con gusto te ayudo a buscar otro: cuéntame qué calzado te gustaría.`,
      true,
      null,
    );
  }
  if (memoria && esAgradecimiento(texto)) {
    return paso(
      '¡Con gusto! 😊 Si quieres revisar otra talla o color, aquí estoy.',
      true,
      previo.color,
    );
  }

  let color =
    leerColor(texto, ficha.colores) ??
    (previo.color && ficha.colores.includes(previo.color)
      ? previo.color
      : null);
  if (!color && ficha.colores.length === 1) color = ficha.colores[0];

  const tallasDe = (c: string | null) =>
    [
      ...new Set(
        ficha.porColor
          .filter((x) => !c || x.color === c)
          .flatMap((x) => x.tallas.map((t) => t.talla)),
      ),
    ].sort((a, b) => a - b);
  const coloresCon = (t: number, excepto: string | null = null) =>
    ficha.porColor
      .filter(
        (x) =>
          x.color && x.color !== excepto && x.tallas.some((y) => y.talla === t),
      )
      .map((x) => x.color as string);
  const precio = (t: number) => pesos(precioParaTalla(t, rangos, precioBase));
  const rangoPrecio = (ts: number[]) => {
    const p = [...new Set(ts.map(precio))];
    const num = ts.map((t) => precioParaTalla(t, rangos, precioBase));
    return p.length > 1
      ? `${pesos(Math.min(...num))} a ${pesos(Math.max(...num))} según la talla`
      : p[0];
  };
  const lineaLink = () =>
    pagina
      ? `\n\n📲 Mira aquí la presentación de nuestros productos: ${pagina}`
      : '';
  const pidioLink = quiereLink(texto);
  const sinPagina =
    pidioLink && !pagina
      ? '\n\nPor ahora no tengo una página para mostrarte ese modelo, pero con gusto te cuento todo por aquí 😊'
      : '';

  const rango = leerRango(texto, producto.modelo);
  let talla = rango ? null : leerTalla(texto, producto.modelo);
  // «¿y en miel?»: cambió de color sin decir número, se usa la talla que ya había pedido.
  if (
    talla === null &&
    !rango &&
    previo.talla != null &&
    leerColor(texto, ficha.colores)
  ) {
    talla = previo.talla;
  }

  // 1) El cliente ya dio su número: se confirma o se ofrecen opciones cercanas.
  if (talla !== null) {
    const disponibles = tallasDe(color);
    if (disponibles.includes(talla)) {
      const donde = color
        ? ` en ${color}`
        : coloresCon(talla).length
          ? ` en: ${lista(coloresCon(talla))}`
          : '';
      return {
        ...paso(
          `${titulo}\n✅ ¡Buenas noticias! Sí tenemos talla ${talla}${donde}.\nPrecio: ${precio(talla)} el par.\n¿Te ayudo con algo más? 😊${pidioLink ? lineaLink() || sinPagina : ''}`,
          false,
          color,
          pidioLink && !!pagina,
          talla,
        ),
        disponible: true,
      };
    }
    const otros = color ? coloresCon(talla, color) : [];
    const abajo = [...disponibles].filter((t) => t < talla).pop();
    const arriba = disponibles.find((t) => t > talla);
    const cercanas = [abajo, arriba].filter(
      (t): t is number => t !== undefined && Math.abs(t - talla) <= 2,
    );
    const lineas: string[] = [];
    if (color && otros.length) {
      lineas.push(
        `En ${color} el ${talla} no lo tengo, pero ese mismo número sí lo tengo en: ${lista(otros)}.`,
      );
    } else {
      lineas.push(
        color
          ? `En ${color} el ${talla} no lo tengo por ahora.`
          : `El ${talla} no lo tengo por ahora.`,
      );
    }
    if (cercanas.length) {
      lineas.push(
        `${color ? `En ${color} sí tengo` : 'Pero sí tengo'}:\n${cercanas
          .map(
            (t) =>
              `• ${t} — ${precio(t)}${color ? '' : coloresCon(t).length ? ` (${lista(coloresCon(t))})` : ''}`,
          )
          .join('\n')}\n¿Te late alguna de esas opciones? 😊`,
      );
    } else if (disponibles.length) {
      lineas.push(
        `Las numeraciones que sí tengo${color ? ` en ${color}` : ''} son: ${resumirTallas(disponibles)}. ¿Cuál te gustaría?`,
      );
    }
    return paso(`${titulo}\n${lineas.join('\n')}`, false, color, false, talla);
  }

  // 2) Pidió un rango («15 al 17»): se le dicen los números exactos de ese rango.
  if (rango) {
    const dentro = tallasDe(color).filter(
      (t) => t >= rango.desde && t <= rango.hasta,
    );
    return paso(
      dentro.length
        ? `${titulo}\nEn ese rango${color ? ` en ${color}` : ''} tengo: ${dentro.join(', ')}.\n¿Cuál es tu número? 😊`
        : `${titulo}\nEn ese rango no tengo existencias por ahora. Lo que sí tengo${color ? ` en ${color}` : ''}: ${resumirTallas(tallasDe(color))}. ¿Cuál te gustaría?`,
      true,
      color,
    );
  }

  // 3) Falta el color.
  if (!color && ficha.colores.length > 1) {
    const conLink = !previo.linkEnviado || pidioLink;
    return paso(
      `¡Listo, ya identifiqué cuál es: ${titulo}! 👌\nPrecio: ${rangoPrecio(tallasDe(null))}.\nLo tenemos en estos colores:\n${ficha.colores.map((c) => `• ${c}`).join('\n')}\n¿Cuál te gusta más?${conLink ? lineaLink() || sinPagina : ''}`,
      true,
      null,
      conLink && !!pagina,
    );
  }

  // 4) Falta la numeración: se pregunta por grupos.
  const ts = tallasDe(color);
  const grupos = bandas(ts);
  return paso(
    `${titulo}${color ? ` en ${color}` : ''}: ¡muy buena elección! 👌\nPrecio: ${rangoPrecio(ts)}.\n` +
      (grupos
        ? `¿En qué numeración la buscas?\n${grupos.map((g) => `• ${g}`).join('\n')}\nO dime directamente tu número 😉`
        : `Tengo las tallas: ${ts.join(', ')}. ¿Cuál es tu número?`) +
      (pidioLink ? lineaLink() || sinPagina : ''),
    true,
    color,
    pidioLink && !!pagina,
  );
}

/** Respuesta de un solo mensaje (sin memoria): se usa en pruebas y como atajo. */
export function respuestaProducto(
  producto: Producto,
  ficha: Ficha,
  rangos: { medidaInicio: number; medidaFin: number; precioPublico: number }[],
  precioBase: number,
  texto: string,
): string {
  return pasoConversacion(
    producto,
    ficha,
    rangos,
    precioBase,
    texto,
    null,
    null,
  ).texto;
}

export const AYUDA =
  '¡Hola de nuevo! 😊 ¿Estás buscando algún calzado en especial? Cuéntame qué modelo tienes en mente y, si quieres, tu talla y color, y con gusto te digo qué tenemos.';

export const respuestaVarios = (modelos: Producto[]) =>
  `¡Tenemos varios que podrían gustarte! 😊\n${modelos
    .slice(0, 5)
    .map((m) => `• ${m.nombre} ${m.modelo}`.trim())
    .join(
      '\n',
    )}\n¿Cuál te llama la atención? Dime su nombre y número de modelo y te cuento los detalles.`;

export const SIN_RESULTADO =
  'Mmm, no encontré ese modelo 🤔 ¿Me ayudas con su nombre y número de modelo?';
