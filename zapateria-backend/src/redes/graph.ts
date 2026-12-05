import { BadGatewayException, Logger } from '@nestjs/common';

const GRAPH = 'https://graph.facebook.com/v27.0';
const logger = new Logger('MetaGraph');

/** Llamada a la Graph API. El token va en el cuerpo o header, nunca en logs ni errores. */
export async function graph<T = { id: string }>(
  ruta: string,
  parametros: Record<string, string> = {},
  metodo: 'GET' | 'POST' | 'DELETE' = 'POST',
): Promise<T> {
  const token = process.env.META_PAGE_TOKEN ?? '';
  const consulta = new URLSearchParams(parametros);
  let res: Response;
  try {
    res = await fetch(
      metodo !== 'POST'
        ? `${GRAPH}/${ruta}?${consulta.toString()}`
        : `${GRAPH}/${ruta}`,
      {
        method: metodo,
        headers: { Authorization: `Bearer ${token}` },
        body: metodo === 'POST' ? consulta : undefined,
        signal: AbortSignal.timeout(60000),
      },
    );
  } catch (err) {
    logger.error(`Sin conexión con Meta: ${(err as Error).name}`);
    throw new BadGatewayException(
      'No se pudo contactar a Meta. Intenta de nuevo.',
    );
  }
  const json = (await res.json().catch(() => ({}))) as T & {
    error?: { message?: string; error_user_msg?: string; code?: number };
  };
  if (!res.ok || json.error) {
    const motivo =
      json.error?.error_user_msg ||
      json.error?.message ||
      `error ${res.status}`;
    logger.error(
      `Meta rechazó ${ruta.split('/').pop()}: ${motivo} (${json.error?.code ?? res.status})`,
    );
    throw new BadGatewayException(`Meta: ${motivo}`);
  }
  return json;
}
