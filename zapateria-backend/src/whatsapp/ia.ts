/**
 * La IA solo redacta con naturalidad la respuesta que el sistema ya armó con el inventario.
 * Nunca decide precios, tallas ni existencias: si dice algo que no estaba en esos datos, la
 * respuesta se descarta y se manda la del sistema.
 */

const URL_OPENAI = 'https://api.openai.com/v1/responses';
const TIMEOUT_MS = 12000;

const INSTRUCCIONES = `Eres el asistente de WhatsApp de Zapatería La Prodigiosa (Morelia, México). Escribes en español de México con calidez y cercanía, como una vendedora amable de la tienda: breve (máximo 6 líneas), con 1 o 2 emojis como máximo, sin exagerar y sin sonar a formulario.
Recibes un DATOS_VERIFICADOS con lo que dice el sistema de la tienda y el MENSAJE del cliente.
Reglas estrictas:
- Usa únicamente la información de DATOS_VERIFICADOS. Conserva tal cual cada precio, talla, color, modelo y dirección.
- No inventes ni cambies precios, tallas, colores, existencias, horarios, envíos, descuentos, apartados, garantías ni formas de pago.
- Si el cliente pregunta algo que no está en DATOS_VERIFICADOS, di que no tienes ese dato y que lo confirman en tienda.
- No pidas datos personales. No prometas nada que no esté escrito en DATOS_VERIFICADOS.
- No saludes ni te presentes: el sistema ya lo hace por su cuenta.
- No des la dirección ni invites a visitar la tienda a menos que el cliente lo pida; nunca presiones.\n- Termina con una pregunta amable y abierta (por ejemplo qué talla necesita o si busca algún calzado en especial).`;

export interface ClienteIa {
  redactar(datos: string, mensaje: string): Promise<string | null>;
}

/** Cliente de OpenAI (Responses API, sin guardar la conversación en su servidor). */
export class OpenAiRedactor implements ClienteIa {
  constructor(
    private readonly clave: string,
    private readonly modelo = 'gpt-5-nano',
  ) {}

  async redactar(datos: string, mensaje: string): Promise<string | null> {
    const res = await fetch(URL_OPENAI, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.clave}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.modelo,
        store: false,
        reasoning: { effort: 'minimal' },
        max_output_tokens: 450,
        input: [
          { role: 'system', content: INSTRUCCIONES },
          {
            role: 'user',
            content: `DATOS_VERIFICADOS:\n${datos}\n\nMENSAJE:\n${mensaje}`,
          },
        ],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`OpenAI respondió ${res.status}`);
    const json = (await res.json()) as {
      output?: { content?: { type?: string; text?: string }[] }[];
    };
    const texto = (json.output ?? [])
      .flatMap((o) => o.content ?? [])
      .filter((c) => c.type === 'output_text' && c.text)
      .map((c) => c.text)
      .join('\n')
      .trim();
    return texto || null;
  }
}

const numeros = (t: string) =>
  new Set((t.replace(/,/g, '.').match(/\d+(?:\.\d+)?/g) ?? []).map(Number));

const PROHIBIDAS =
  /\b(descuent|promoci[oó]n|env[ií]o|enviam|enviar|paqueter|domicilio|garant[ií]|meses sin intereses|apart(?:ar|o|amos|ado)|reserv|guard(?:e|ar|amos|o)|mand(?:e|emos|amos|ar)|tarjet|transferenc|devoluc)\w*/i;

/**
 * La respuesta de la IA solo vale si no agrega números nuevos (precios, tallas, modelos…)
 * y no promete cosas que la tienda no ha dicho.
 */
export function respuestaConfiable(
  ia: string,
  datos: string,
  mensaje: string,
): boolean {
  const permitidos = new Set([...numeros(datos), ...numeros(mensaje)]);
  for (const n of numeros(ia)) if (!permitidos.has(n)) return false;
  const dichoAntes = `${datos} ${mensaje}`;
  const frase = PROHIBIDAS.exec(ia);
  if (frase && !new RegExp(frase[0], 'i').test(dichoAntes)) return false;
  return ia.length >= 10 && ia.length <= 900;
}
