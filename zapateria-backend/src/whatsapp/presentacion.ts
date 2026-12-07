import { sinAcentos } from './consulta';

/** Palabras que, solas, hacen de un mensaje un simple saludo o petición de ayuda. */
const SALUDOS = new Set([
  'hola',
  'holi',
  'ola',
  'buenas',
  'buenos',
  'buen',
  'dia',
  'dias',
  'tardes',
  'noches',
  'que',
  'tal',
  'hey',
  'hi',
  'hello',
  'saludos',
  'como',
  'estas',
  'esta',
  'estan',
  'info',
  'informacion',
  'ayuda',
  'menu',
]);

export type TipoMensaje = 'saludo' | 'consulta';

/** «saludo» si solo saluda o pide ayuda; «consulta» si trae algo más (modelo, talla, pregunta…). */
export function tipoDeMensaje(texto: string): TipoMensaje {
  const palabras = sinAcentos(texto)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  return palabras.every((p) => SALUDOS.has(p)) ? 'saludo' : 'consulta';
}

export const PRESENTACION =
  '¡Hola! 👋 Soy el asistente virtual de Zapatería La Prodigiosa 👟, en Morelia.';

/** Primer mensaje de la conversación: el bot siempre se presenta antes de contestar. */
export function conPresentacion(tipo: TipoMensaje, respuesta: string): string {
  if (tipo === 'saludo') {
    return `${PRESENTACION}\n\n¿Estás buscando algún calzado en especial? Cuéntame qué modelo tienes en mente y, si quieres, tu talla y color, y con gusto te digo qué tenemos 😊\nPor ejemplo: «Karemboo 090 talla 16 color café».`;
  }
  return `${PRESENTACION} Con mucho gusto te ayudo con lo que buscas:\n\n${respuesta}`;
}

/**
 * Recuerda, solo en memoria y sin guardar el número, quién escribió hace poco, para saber
 * si un mensaje es el primero de una conversación nueva.
 */
export class Conversaciones {
  private readonly ultimo = new Map<string, number>();

  constructor(private readonly vigenciaMs = 6 * 60 * 60 * 1000) {}

  /** true si es el primer mensaje de ese cliente o si pasó mucho tiempo sin escribir. */
  registrar(clave: string, ahora = Date.now()): boolean {
    for (const [k, t] of this.ultimo) {
      if (ahora - t > this.vigenciaMs) this.ultimo.delete(k);
    }
    const nueva = !this.ultimo.has(clave);
    this.ultimo.set(clave, ahora);
    return nueva;
  }
}
