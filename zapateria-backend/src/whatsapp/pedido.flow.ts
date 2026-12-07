import { sinAcentos } from './consulta';

/** Prefijo de los botones del pedido. */
export const PREFIJO_PEDIDO = 'ped:';
export const BOTON = {
  iniciar: 'ped:ini',
  otros: 'ped:otros',
  tienda: 'ped:tienda',
  domicilio: 'ped:domicilio',
  confirmar: 'ped:ok',
  cancelar: 'ped:no',
} as const;

export type FasePedido =
  | 'entrega'
  | 'nombre'
  | 'calle'
  | 'colonia'
  | 'cp'
  | 'confirmar';

export interface Borrador {
  item: {
    zapatoId: string;
    colorId: string;
    nombre: string;
    color: string | null;
    talla: number;
    precio: number;
  };
  fase: FasePedido;
  entrega?: 'tienda' | 'domicilio';
  nombre?: string;
  calle?: string;
  colonia?: string;
  cp?: string;
  zona?: 'local' | 'nacional';
}

/** Lo que el bot contesta en cada paso, con botones si los lleva. */
export interface Mensaje {
  texto: string;
  botones?: { titulo: string; id: string }[];
}

export interface Resultado {
  borrador: Borrador;
  mensaje: Mensaje;
  /** El cliente confirmó (hay que crear el pedido) o canceló (hay que olvidarlo). */
  accion?: 'crear' | 'cancelar';
}

const BOTONES_ENTREGA = [
  { titulo: 'Recoger en tienda', id: BOTON.tienda },
  { titulo: 'A domicilio', id: BOTON.domicilio },
];
const BOTONES_CONFIRMAR = [
  { titulo: 'Confirmar', id: BOTON.confirmar },
  { titulo: 'Cancelar', id: BOTON.cancelar },
];

const pesos = (n: number) => `$${n}`;

/** Quita caracteres de control y espacios de más; null si queda vacío o muy largo. */
export function limpiarTexto(t: string, max: number): string | null {
  const x = t
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return x.length > 0 && x.length <= max ? x : null;
}

export function pideCancelar(texto: string): boolean {
  const t = sinAcentos(texto)
    .replace(/[^a-z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return /^(cancelar|cancela|cancelalo|ya no|mejor no|no gracias|olvidalo|olvidalo gracias)$/.test(
    t,
  );
}

const esSi = (t: string) =>
  /^(si|sii|sip|ok|va|vale|confirmo|confirmar|dale|claro|de acuerdo|listo)$/.test(
    sinAcentos(t)
      .replace(/[^a-z ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  );
const esNo = (t: string) =>
  /^(no|nel|nop)$/.test(sinAcentos(t).replace(/[^a-z]/g, ''));

/**
 * Código postal de Morelia: se entrega con mensajería local. Se configura con
 * PEDIDOS_CP_LOCAL («58000-58399,58400-58499»); fuera de esos rangos es envío nacional.
 */
export function zonaDeCp(
  cp: string,
  rangos = process.env.PEDIDOS_CP_LOCAL,
): 'local' | 'nacional' {
  const n = Number(cp);
  const lista = (rangos || '58000-58399')
    .split(',')
    .map((r) => r.trim().split('-').map(Number))
    .filter((r) => r.length === 2 && r.every(Number.isFinite));
  return lista.some(([a, b]) => n >= a && n <= b) ? 'local' : 'nacional';
}

/** Resumen del pedido para que el cliente lo revise antes de confirmar. */
export function resumen(b: Borrador): string {
  const color = b.item.color ? ` ${b.item.color}` : '';
  const lineas = [
    `🧾 *Resumen de tu pedido*`,
    `${b.item.nombre}${color}, talla ${b.item.talla} — ${pesos(b.item.precio)}`,
    b.entrega === 'tienda'
      ? `Entrega: recoger en tienda`
      : `Entrega: a domicilio (${b.zona === 'local' ? 'Morelia' : 'fuera de Morelia'})`,
    `A nombre de: ${b.nombre}`,
  ];
  if (b.entrega === 'domicilio') {
    lineas.push(`Dirección: ${b.calle}, ${b.colonia}, C.P. ${b.cp}`);
    lineas.push('El costo del envío te lo confirmamos antes de cobrar.');
  }
  lineas.push(`Total del calzado: ${pesos(b.item.precio)}`);
  return lineas.join('\n');
}

const preguntaEntrega = (): Mensaje => ({
  texto: '¡Perfecto! 🎉 ¿Cómo lo quieres?',
  botones: BOTONES_ENTREGA,
});

/** Arranca el pedido de un calzado ya elegido (modelo, color y talla). */
export function iniciar(item: Borrador['item']): Resultado {
  return {
    borrador: { item, fase: 'entrega' },
    mensaje: preguntaEntrega(),
  };
}

function aNombre(b: Borrador): Resultado {
  return {
    borrador: { ...b, fase: 'nombre' },
    mensaje: {
      texto:
        b.entrega === 'tienda'
          ? 'Va, lo apartamos para que lo recojas en tienda 😊 ¿A nombre de quién lo dejamos?'
          : 'Va, te lo mandamos a domicilio 😊 ¿A nombre de quién va el pedido?',
    },
  };
}

/**
 * Un paso del pedido: recibe lo que escribió el cliente o el botón que tocó (`entrada`) y
 * devuelve el siguiente borrador y mensaje. No guarda nada: solo decide.
 */
export function avanzar(
  b: Borrador,
  entrada: string,
  boton?: string,
): Resultado {
  if (boton === BOTON.cancelar || (!boton && pideCancelar(entrada))) {
    return {
      borrador: b,
      mensaje: {
        texto:
          'Sin problema, no hay ningún compromiso 😊 Cuando quieras retomarlo o ver otras opciones, aquí estoy.',
      },
      accion: 'cancelar',
    };
  }
  const t = entrada.trim();
  const n = sinAcentos(t);

  switch (b.fase) {
    case 'entrega': {
      const eleccion =
        boton === BOTON.tienda || /\b(tienda|recoger|recojo|paso por)\b/.test(n)
          ? 'tienda'
          : boton === BOTON.domicilio ||
              /\b(domicilio|envio|enviar|mandar|casa)\b/.test(n)
            ? 'domicilio'
            : null;
      if (!eleccion) return { borrador: b, mensaje: preguntaEntrega() };
      return aNombre({ ...b, entrega: eleccion });
    }
    case 'nombre': {
      const nombre = limpiarTexto(t, 60);
      if (!nombre || nombre.length < 2 || !/[a-záéíóúñ]/i.test(nombre)) {
        return {
          borrador: b,
          mensaje: { texto: 'Perdón, ¿me repites tu nombre? 😊' },
        };
      }
      if (b.entrega === 'tienda') {
        const listo = { ...b, nombre, fase: 'confirmar' as const };
        return {
          borrador: listo,
          mensaje: {
            texto: `${resumen(listo)}\n\n¿Lo confirmamos?`,
            botones: BOTONES_CONFIRMAR,
          },
        };
      }
      return {
        borrador: { ...b, nombre, fase: 'calle' },
        mensaje: {
          texto: `Gracias, ${nombre} 😊 ¿Cuál es la calle y el número?`,
        },
      };
    }
    case 'calle': {
      const calle = limpiarTexto(t, 100);
      if (!calle || calle.length < 4) {
        return {
          borrador: b,
          mensaje: { texto: '¿Me das la calle y el número, por favor? 🏠' },
        };
      }
      return {
        borrador: { ...b, calle, fase: 'colonia' },
        mensaje: { texto: '¿En qué colonia?' },
      };
    }
    case 'colonia': {
      const colonia = limpiarTexto(t, 80);
      if (!colonia || colonia.length < 3) {
        return { borrador: b, mensaje: { texto: '¿Me dices la colonia?' } };
      }
      return {
        borrador: { ...b, colonia, fase: 'cp' },
        mensaje: { texto: '¿Y el código postal? (5 números)' },
      };
    }
    case 'cp': {
      const cp = /\b(\d{5})\b/.exec(t)?.[1];
      if (!cp) {
        return {
          borrador: b,
          mensaje: {
            texto: 'El código postal son 5 números, ¿me lo repites? 📮',
          },
        };
      }
      const listo = {
        ...b,
        cp,
        zona: zonaDeCp(cp),
        fase: 'confirmar' as const,
      };
      return {
        borrador: listo,
        mensaje: {
          texto: `${resumen(listo)}\n\n¿Lo confirmamos?`,
          botones: BOTONES_CONFIRMAR,
        },
      };
    }
    case 'confirmar': {
      if (boton === BOTON.confirmar || esSi(t)) {
        return {
          borrador: b,
          mensaje: { texto: '' },
          accion: 'crear',
        };
      }
      if (esNo(t)) return avanzar(b, '', BOTON.cancelar);
      return {
        borrador: b,
        mensaje: {
          texto: `${resumen(b)}\n\n¿Lo confirmamos?`,
          botones: BOTONES_CONFIRMAR,
        },
      };
    }
  }
}
