import { Criterios } from './catalogo';
import type { Borrador } from './pedido.flow';
import { sinAcentos } from './consulta';

/** Lo que el bot recuerda de un cliente mientras la conversación sigue viva. */
export interface Contexto {
  zapatoId: string;
  color: string | null;
  linkEnviado: boolean;
  talla?: number | null;
  /** Lo que el cliente buscó antes de elegir un calzado (color y talla, para no volver a preguntarlos). */
  criterios?: Criterios;
  /** Calzados ofrecidos con fotos y botones, en orden: «la 2» se entiende como el segundo. */
  ofrecidas?: string[];
  /** Desde qué posición de las coincidencias van las `ofrecidas` (para «más»). */
  desde?: number;
  /** Todo lo que ya se le mostró en esta búsqueda, para no repetir al ofrecer alternativas. */
  vistas?: string[];
  /** Pedido a medias: lo que va diciendo el cliente para recoger o recibir su calzado. */
  pedido?: Borrador;
  /** Búsqueda abierta a medias: el bot pide numeración y color antes de mostrar opciones. */
  buscando?: {
    criterios: Criterios;
    preguntoTalla: boolean;
    preguntoColor: boolean;
  };
}

/**
 * Memoria de corto plazo, solo en RAM y con una clave que no es el número: permite que
 * «café» o «16» se entiendan como respuesta a la pregunta anterior. Caduca sola.
 */
export class Contextos {
  private readonly datos = new Map<string, Contexto & { ts: number }>();

  constructor(private readonly vigenciaMs = 30 * 60 * 1000) {}

  get(clave: string, ahora = Date.now()): Contexto | undefined {
    for (const [k, v] of this.datos) {
      if (ahora - v.ts > this.vigenciaMs) this.datos.delete(k);
    }
    return this.datos.get(clave);
  }

  set(clave: string, contexto: Contexto, ahora = Date.now()): void {
    this.datos.set(clave, { ...contexto, ts: ahora });
  }
}

/** Páginas de presentación que se pueden mandar por modelo (se agrega una línea por modelo). */
const PAGINAS: Record<string, string> = {
  'karemboo 090':
    process.env.WHATSAPP_PAGINA_KAREMBOO ||
    'https://karemboo.aragorn-system.com',
};

/** Link de la página del modelo, o null si ese modelo no tiene. */
export function paginaDe(producto: {
  nombre: string;
  modelo: string;
}): string | null {
  const clave = sinAcentos(`${producto.nombre} ${producto.modelo}`)
    .replace(/\s+/g, ' ')
    .trim();
  return PAGINAS[clave] ?? null;
}
