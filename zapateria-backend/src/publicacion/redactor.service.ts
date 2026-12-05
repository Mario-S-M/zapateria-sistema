import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';

import { chatLocal, direccionViva, respaldoLocal } from './ollama-local';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const OPENROUTER_KEY_URL = 'https://openrouter.ai/api/v1/key';
// Gratuitos y con visión; si uno está saturado, OpenRouter usa el siguiente (admite 3).
const OPENROUTER_MODELOS = [
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3.5-super-vl:free',
  'particle-ai/particle-1:free',
];
const TIMEOUT_MS = 180000;

export interface CuotaOpenRouter {
  usadas: number;
  limite: number;
  restantes: number;
}

export type OrigenIa = 'openrouter' | 'local';

export interface TextoGenerado {
  origen?: OrigenIa;
  titulo: string;
  descripcion: string;
  porVerificar: string[];
}

const INSTRUCCIONES = `Eres redactor de anuncios de calzado para Facebook Marketplace en español de México.
Recibes los datos del producto y, normalmente, sus fotos. Observa las fotos con atención y describe lo que de verdad se ve:
tipo de calzado, silueta, altura, forma de la punta, tipo de tacón o suela, cierre (agujetas, cierre, hebilla, resorte, velcro),
textura y acabado aparentes, costuras, adornos, combinación de colores y con qué ropa u ocasión combina.

Devuelve solo un objeto JSON con estas claves:
- "titulo": máximo 70 caracteres, claro y buscable: tipo de calzado, para quién y un rasgo visible.
- "descripcion": dos párrafos cortos (45 a 70 palabras en total): primero cómo es y qué lo distingue en la foto; después para qué ocasión y con qué ropa usarlo. Sin relleno.
- "caracteristicas": exactamente 5 detalles visibles y distintos, cada uno de máximo 8 palabras.
- "fotoMuestraCalzado": true o false.
- "porVerificar": datos que una persona debe confirmar (material real, altura del tacón, etc.).

Reglas:
- No inventes marca, material real, plantilla, impermeabilidad, envíos, descuentos ni garantías. Si algo solo "parece", dilo como "acabado tipo gamuza" y agrégalo a porVerificar.
- No menciones precios, tallas ni existencias: el sistema los agrega después.
- Los colores disponibles son los de los datos; la foto puede mostrar solo uno.
- Si las fotos no muestran el calzado o no hay fotos, pon "fotoMuestraCalzado": false y no describas detalles visuales.
- Habla solo del calzado: no menciones manos, personas, muebles, el fondo ni el lugar de la foto.
- "porVerificar" siempre incluye el material real si no viene en los datos.
- "categoria" dice qué tipo de calzado es: úsala y no la contradigas.
- "publico" sale de las tallas: "infantil" es para niñas y niños, "adulto" para personas adultas. Respétalo y, si es infantil, dilo en el título. Si el nombre dice niña o niño, respétalo.
- Nombra solo colores que estén en "colores".
- Texto plano, sin markdown ni hashtags.`;

function tipoImagen(base64: string): string {
  if (base64.startsWith('iVBOR')) return 'image/png';
  if (base64.startsWith('UklGR')) return 'image/webp';
  return 'image/jpeg';
}

/** OpenRouter no puede atender ahora: vale la pena intentar el respaldo. */
class SinServicio extends BadGatewayException {}

@Injectable()
export class RedactorService {
  private readonly logger = new Logger(RedactorService.name);

  /** OpenRouter primero; si se agota o está caído, el Ollama de la Mac (si está configurado). */
  async redactar(
    datos: Record<string, unknown>,
    fotos: string[] = [],
    { soloOpenRouter = false } = {},
  ): Promise<TextoGenerado> {
    const local = soloOpenRouter ? null : respaldoLocal();
    const key = process.env.OPENROUTER_API_KEY;
    if (key || !local) {
      try {
        const texto = await this.conOpenRouter(this.apiKey(), datos, fotos);
        return { ...texto, origen: 'openrouter' };
      } catch (e) {
        if (!local || !(e instanceof SinServicio)) throw e;
      }
    }
    let contenido: string;
    try {
      contenido = await chatLocal(local, {
        stream: false,
        format: 'json',
        think: false,
        messages: [
          { role: 'system', content: INSTRUCCIONES },
          {
            role: 'user',
            content: JSON.stringify(datos),
            ...(fotos.length ? { images: fotos } : {}),
          },
        ],
      });
    } catch (err) {
      this.logger.error(`Respaldo local: ${(err as Error).message}`);
      throw new BadGatewayException(
        'OpenRouter no está disponible y el respaldo de la Mac no responde (revisa que esté encendida)',
      );
    }
    return { ...this.interpretar(contenido), origen: 'local' };
  }

  async estadoRespaldo(): Promise<'disponible' | 'apagado' | 'sin_configurar'> {
    const local = respaldoLocal();
    if (!local) return 'sin_configurar';
    return (await direccionViva(local)) ? 'disponible' : 'apagado';
  }

  /** Solicitudes gratuitas usadas hoy en toda la cuenta de OpenRouter. */
  async cuota(): Promise<CuotaOpenRouter> {
    let res: Response;
    try {
      res = await fetch(OPENROUTER_KEY_URL, {
        headers: { Authorization: `Bearer ${this.apiKey()}` },
        signal: AbortSignal.timeout(10000),
      });
    } catch (err) {
      if (err instanceof ServiceUnavailableException) throw err;
      throw new BadGatewayException('No se pudo consultar la cuota');
    }
    const json = res.ok
      ? ((await res.json()) as {
          data?: {
            free_model_daily_requests?: {
              used: number;
              limit: number;
              remaining: number;
            };
          };
        })
      : null;
    const c = json?.data?.free_model_daily_requests;
    if (!c) throw new BadGatewayException('OpenRouter no informó la cuota');
    return { usadas: c.used, limite: c.limit, restantes: c.remaining };
  }

  private apiKey(): string {
    const key = process.env.OPENROUTER_API_KEY;
    if (!key) {
      throw new ServiceUnavailableException(
        'La redacción con IA no está configurada: falta OPENROUTER_API_KEY en el backend',
      );
    }
    return key;
  }

  private async conOpenRouter(
    apiKey: string,
    datos: Record<string, unknown>,
    fotos: string[],
  ): Promise<TextoGenerado> {
    const propio = process.env.OPENROUTER_MODEL;
    const modelos = propio ? [propio] : OPENROUTER_MODELOS;
    const res = await this.enviar(
      OPENROUTER_URL,
      { Authorization: `Bearer ${apiKey}` },
      {
        models: modelos,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: INSTRUCCIONES },
          {
            role: 'user',
            content: [
              { type: 'text', text: JSON.stringify(datos) },
              ...fotos.map((f) => ({
                type: 'image_url',
                image_url: { url: `data:${tipoImagen(f)};base64,${f}` },
              })),
            ],
          },
        ],
      },
    );
    if (!res.ok) {
      this.logger.error(`OpenRouter respondió ${res.status}`);
      const mensaje =
        res.status === 429
          ? 'OpenRouter está saturado o se agotó la cuota gratuita (se renueva a las 6 p. m. del centro de México).'
          : `OpenRouter respondió con error (${res.status}). Revisa la API key y el modelo.`;
      throw res.status === 429 || res.status === 402 || res.status >= 500
        ? new SinServicio(mensaje)
        : new BadGatewayException(mensaje);
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    return this.interpretar(data.choices?.[0]?.message?.content ?? '');
  }

  private async enviar(
    url: string,
    headers: Record<string, string>,
    body: unknown,
  ): Promise<Response> {
    try {
      return await fetch(url, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      this.logger.error(
        `No se pudo contactar a la IA: ${(err as Error).message}`,
      );
      throw new SinServicio(
        'No se pudo contactar al servicio de IA. Intenta de nuevo.',
      );
    }
  }

  /** Algunos modelos envuelven el JSON en texto o ```json: se toma el objeto. */
  interpretar(contenido: string): TextoGenerado {
    const inicio = contenido.indexOf('{');
    const fin = contenido.lastIndexOf('}');
    try {
      const j = JSON.parse(contenido.slice(inicio, fin + 1)) as Record<
        string,
        unknown
      >;
      const titulo = typeof j.titulo === 'string' ? j.titulo.trim() : '';
      const descripcion =
        typeof j.descripcion === 'string' ? j.descripcion.trim() : '';
      if (!titulo || !descripcion) throw new Error('faltan campos');
      const textos = (v: unknown) =>
        Array.isArray(v)
          ? v.filter((x): x is string => typeof x === 'string' && !!x.trim())
          : [];
      const caracteristicas = textos(j.caracteristicas).slice(0, 5);
      const porVerificar = textos(j.porVerificar);
      if (j.fotoMuestraCalzado === false) {
        porVerificar.unshift(
          'La foto no muestra el calzado: súbele una foto real del producto',
        );
      }
      return {
        titulo: titulo.slice(0, 100),
        descripcion: caracteristicas.length
          ? `${descripcion}\n\nCaracterísticas:\n${caracteristicas.map((c) => `✔ ${c.trim()}`).join('\n')}`
          : descripcion,
        porVerificar,
      };
    } catch {
      this.logger.error('La IA devolvió una respuesta sin el formato');
      throw new BadGatewayException(
        'La IA devolvió una respuesta inválida. Intenta de nuevo.',
      );
    }
  }
}
