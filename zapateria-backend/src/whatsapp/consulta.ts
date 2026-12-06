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

/** Talla escrita por el cliente: «talla 16», «16.5» o un número suelto razonable. */
export function leerTalla(texto: string, modelo: string): number | null {
  const t = sinAcentos(texto).replace(',', '.');
  const marcada = /talla\s*(\d{1,2}(?:\.5)?)/.exec(t);
  if (marcada) return Number(marcada[1]);
  const sueltos = [...t.matchAll(/\b(\d{2}(?:\.5)?)\b/g)]
    .map((m) => m[1])
    .filter((n) => n !== sinAcentos(modelo));
  const n = sueltos.map(Number).find((v) => v >= 10 && v <= 45);
  return n ?? null;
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

export function respuestaProducto(
  producto: Producto,
  ficha: Ficha,
  rangos: { medidaInicio: number; medidaFin: number; precioPublico: number }[],
  precioBase: number,
  texto: string,
): string {
  const titulo = `*${producto.nombre} ${producto.modelo}*`.trim();
  if (!ficha.stock) {
    return `${titulo}\nPor ahora no tenemos existencias de este modelo. ¿Quieres que te avisemos cuando llegue? Escríbenos aquí mismo.`;
  }
  const color = leerColor(texto, ficha.colores);
  const talla = leerTalla(texto, producto.modelo);
  const linea = (m: string) => `${titulo}\n${m}`;

  if (talla !== null) {
    const precio = pesos(precioParaTalla(talla, rangos, precioBase));
    const lineas = ficha.porColor.filter(
      (c) => c.color && (!color || c.color === color),
    );
    const hay = lineas.filter((c) => c.tallas.some((t) => t.talla === talla));
    if (hay.length) {
      return linea(
        `✅ Sí tenemos talla ${talla}${color ? ` en ${color}` : ` en: ${hay.map((c) => c.color).join(', ')}`}.\n` +
          `Precio: ${precio} el par.\n📍 Visítanos: ${DIRECCION}.\nPasa por ella a la tienda o escríbenos aquí.`,
      );
    }
    const otras = (color ? lineas : ficha.porColor).flatMap((c) =>
      c.tallas.map((t) => t.talla),
    );
    return linea(
      `Por ahora no tenemos talla ${talla}${color ? ` en ${color}` : ''}.\n` +
        (otras.length
          ? `Tallas disponibles: ${resumirTallas([...new Set(otras)])}.`
          : 'Sin existencias en ese color.'),
    );
  }

  if (color) {
    // Llegó solo el color (por ejemplo desde la página): se dicen sus tallas y se pregunta la talla.
    const tallas =
      ficha.porColor
        .find((c) => c.color === color)
        ?.tallas.map((t) => t.talla) ?? [];
    if (!tallas.length) {
      return linea(
        `Por ahora no tenemos ${color}. Colores disponibles: ${ficha.colores.join(', ') || 'ninguno'}.`,
      );
    }
    const costos = [
      ...new Set(tallas.map((t) => precioParaTalla(t, rangos, precioBase))),
    ];
    const rangoColor =
      costos.length > 1
        ? `${pesos(Math.min(...costos))} a ${pesos(Math.max(...costos))} según la talla`
        : pesos(costos[0]);
    return linea(
      `Sí tenemos ${color} 👌\nPrecio: ${rangoColor}.\nTallas (MX): ${resumirTallas(tallas)}.\n¿Qué talla buscas? Con eso te confirmo existencias. 📍 ${DIRECCION}`,
    );
  }

  const precios = [...new Set(ficha.precios.map((p) => p.precio))];
  const rango =
    precios.length > 1
      ? `${pesos(Math.min(...precios))} a ${pesos(Math.max(...precios))} según la talla`
      : pesos(precios[0] ?? precioBase);
  return linea(
    `Precio: ${rango}.\n` +
      (ficha.colores.length ? `Colores: ${ficha.colores.join(', ')}.\n` : '') +
      `Tallas (MX): ${resumirTallas(ficha.tallas)}.\n` +
      `Dime tu talla y color y te confirmo existencias. 📍 ${DIRECCION}`,
  );
}

export const AYUDA =
  'Hola 👋 Soy el asistente de Zapatería La Prodigiosa. Escríbeme el modelo y, si quieres, tu talla y color. Ejemplo: «Karemboo 090 talla 16 color café».';

export const respuestaVarios = (modelos: Producto[]) =>
  `Encontré varios modelos:\n${modelos
    .slice(0, 5)
    .map((m) => `• ${m.nombre} ${m.modelo}`.trim())
    .join('\n')}\n¿Cuál te interesa? Escribe su nombre y número de modelo.`;

export const SIN_RESULTADO =
  'No encontré ese modelo. Escríbeme el nombre y el número de modelo (por ejemplo «Karemboo 090») o visítanos en ' +
  DIRECCION +
  '.';
