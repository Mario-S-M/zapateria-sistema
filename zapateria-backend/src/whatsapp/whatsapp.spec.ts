import { armarFicha } from '../publicacion/ficha';
import {
  buscarModelos,
  leerColor,
  leerTalla,
  respuestaProducto,
} from './consulta';
import { respuestaConfiable } from './ia';
import { AgrupadorMensajes } from './agrupar';
import { mostrarEscribiendo } from './escribiendo';
import {
  conPresentacion,
  Conversaciones,
  PRESENTACION,
  tipoDeMensaje,
} from './presentacion';
import { firmaTwilio, firmaValida, twiml } from './firma';

const URL = 'https://aragorn-system.com/api/whatsapp/webhook';
const productos = [
  { id: '1', nombre: 'Karemboo', modelo: '090' },
  { id: '2', nombre: 'Karemboo', modelo: '120' },
  { id: '3', nombre: 'Paola', modelo: '3200' },
];

describe('firma de Twilio', () => {
  it('acepta la firma correcta y rechaza cualquier cambio', () => {
    const params = { Body: 'Karemboo 090', From: 'whatsapp:+5215555555555' };
    const firma = firmaTwilio('secreto', URL, params);
    expect(firmaValida('secreto', URL, params, firma)).toBe(true);
    expect(firmaValida('otro', URL, params, firma)).toBe(false);
    expect(firmaValida('secreto', URL, { ...params, Body: 'x' }, firma)).toBe(
      false,
    );
    expect(firmaValida('secreto', URL, params, undefined)).toBe(false);
  });

  it('escapa el texto de la respuesta', () => {
    expect(twiml('a < b & c')).toContain('a &lt; b &amp; c');
  });
});

describe('consulta de WhatsApp', () => {
  it('encuentra el modelo aunque haya relleno, acentos o mayúsculas', () => {
    expect(
      buscarModelos(
        'Hola, me interesa la bota KAREMBOO 090 talla 16',
        productos,
      ),
    ).toEqual([productos[0]]);
    expect(buscarModelos('karemboo', productos)).toHaveLength(2);
    expect(buscarModelos('zapatos rojos', productos)).toEqual([]);
  });

  it('lee talla y color', () => {
    expect(leerTalla('Karemboo 090 talla 16.5 color café', '090')).toBe(16.5);
    expect(leerTalla('karemboo 090 17', '090')).toBe(17);
    expect(leerTalla('karemboo 090', '090')).toBeNull();
    expect(leerColor('la quiero en CAFÉ', ['Cafe/Beige', 'Negro/Gris'])).toBe(
      'Cafe/Beige',
    );
  });

  const ficha = armarFicha(
    [
      { talla: 15, cantidad: 2, color: 'Cafe/Beige' },
      { talla: 18, cantidad: 1, color: 'Negro/Gris' },
    ],
    [
      { medidaInicio: 13, medidaFin: 17, precioPublico: 368 },
      { medidaInicio: 18, medidaFin: 21, precioPublico: 378 },
    ],
    358,
  );
  const dar = (texto: string) =>
    respuestaProducto(productos[0], ficha, [], 358, texto);

  it('confirma existencias con el precio de la talla', () => {
    expect(dar('karemboo 090 talla 15 cafe')).toContain(
      'Sí tenemos talla 15 en Cafe/Beige',
    );
  });

  it('avisa cuando no hay esa talla y dice cuáles sí', () => {
    const r = dar('karemboo 090 talla 18 cafe');
    expect(r).toContain('no tenemos talla 18 en Cafe/Beige');
    expect(r).toContain('Tallas disponibles: 15');
  });

  it('con solo el color dice sus tallas y pregunta la talla', () => {
    const r = dar('Hola, me interesa la bota Karemboo 090 color Negro/Gris');
    expect(r).toContain('Sí tenemos Negro/Gris');
    expect(r).toContain('Tallas (MX): 18');
    expect(r).toContain('¿Qué talla buscas?');
    expect(dar('karemboo 090 color rojo')).toContain(
      'Colores: Cafe/Beige, Negro/Gris',
    );
  });

  it('sin talla resume precios, colores y tallas', () => {
    const r = dar('karemboo 090');
    expect(r).toContain('Colores: Cafe/Beige, Negro/Gris');
    expect(r).toContain('Tallas (MX): 15, 18');
  });
});

describe('IA con datos verificados', () => {
  const datos =
    '*Karemboo 090*\nPrecio: $358 a $378 según la talla.\nTallas (MX): 13 a 21.5.\n📍 Plan de Ayala 700';
  const mensaje = 'Hola, quiero las karemboo 090';

  it('acepta una redacción que usa solo los datos', () => {
    expect(
      respuestaConfiable(
        '¡Hola! Las Karemboo 090 cuestan de $358 a $378 según la talla (13 a 21.5). ¿Qué talla buscas?',
        datos,
        mensaje,
      ),
    ).toBe(true);
  });

  it('descarta precios, tallas o promesas inventadas', () => {
    expect(
      respuestaConfiable('Cuestan $299 y hay talla 25.', datos, mensaje),
    ).toBe(false);
    expect(
      respuestaConfiable(
        'Hoy tienen descuento del 10%, ven a verlas.',
        datos,
        mensaje,
      ),
    ).toBe(false);
    expect(
      respuestaConfiable('Hacemos envíos a todo México.', datos, mensaje),
    ).toBe(false);
    expect(
      respuestaConfiable(
        '¿Quieres que te guarde la talla 18 o te la mandemos?',
        datos,
        mensaje,
      ),
    ).toBe(false);
    expect(respuestaConfiable('ok', datos, mensaje)).toBe(false);
  });
});

describe('agrupar mensajes seguidos', () => {
  it('varios mensajes casi juntos se contestan una sola vez, con todo el texto', async () => {
    const a = new AgrupadorMensajes(40);
    const [r1, r2, r3] = await Promise.all([
      a.juntar('cliente', 'Hola'),
      a.juntar('cliente', 'Karemboo 090'),
      a.juntar('cliente', 'talla 16 café'),
    ]);
    expect([r1, r2, r3].filter((r) => r !== null)).toEqual([
      'Hola\nKaremboo 090\ntalla 16 café',
    ]);
    expect(r3).not.toBeNull();
  });

  it('mensajes separados en el tiempo se contestan por separado', async () => {
    const a = new AgrupadorMensajes(20);
    expect(await a.juntar('cliente', 'Hola')).toBe('Hola');
    expect(await a.juntar('cliente', 'Karemboo 090')).toBe('Karemboo 090');
  });

  it('cada cliente tiene su propio grupo', async () => {
    const a = new AgrupadorMensajes(30);
    const [x, y] = await Promise.all([
      a.juntar('uno', 'precio'),
      a.juntar('otro', 'tallas'),
    ]);
    expect(x).toBe('precio');
    expect(y).toBe('tallas');
  });

  it('con espera 0 contesta de inmediato', async () => {
    expect(await new AgrupadorMensajes(0).juntar('c', 'hola')).toBe('hola');
  });

  it('la respuesta vacía no manda ningún mensaje', () => {
    expect(twiml('')).toBe(
      '<?xml version="1.0" encoding="UTF-8"?><Response></Response>',
    );
  });
});

describe('presentación del bot', () => {
  it('distingue un saludo de una pregunta directa', () => {
    for (const t of [
      'Hola',
      'hola!!',
      'Buenas tardes',
      'Buenos días',
      'Hola, buenas noches',
      'ayuda',
      'menú',
      '¿Qué tal?',
      '',
    ])
      expect(tipoDeMensaje(t)).toBe('saludo');
    for (const t of [
      'Karemboo 090 talla 16 café',
      'Hola, ¿tienen la talla 16?',
      'Hola\nKaremboo 090',
      '¿Cuánto cuestan las botas?',
      'Hola, me interesa una bota negra',
    ])
      expect(tipoDeMensaje(t)).toBe('consulta');
  });

  it('el primer mensaje siempre se presenta', () => {
    const saludo = conPresentacion('saludo', '');
    expect(saludo).toContain(PRESENTACION);
    expect(saludo).toContain('Karemboo 090');
    const consulta = conPresentacion('consulta', 'Sí tenemos la talla 16.');
    expect(consulta.startsWith(PRESENTACION)).toBe(true);
    expect(consulta).toContain('Sí tenemos la talla 16.');
  });

  it('solo es nueva la primera vez o tras mucho tiempo sin escribir', () => {
    const c = new Conversaciones(1000);
    expect(c.registrar('a', 0)).toBe(true);
    expect(c.registrar('a', 500)).toBe(false);
    expect(c.registrar('b', 600)).toBe(true);
    expect(c.registrar('a', 1400)).toBe(false);
    expect(c.registrar('a', 3000)).toBe(true);
  });
});

describe('indicador «escribiendo…»', () => {
  const cuenta = 'AC' + 'a'.repeat(32);
  const mensaje = 'SM' + 'b'.repeat(32);
  afterEach(() => jest.restoreAllMocks());

  it('llama a Twilio con el mensaje del cliente', async () => {
    const f = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response('{"success":true}', { status: 200 }));
    await mostrarEscribiendo(cuenta, 'token', mensaje);
    expect(f).toHaveBeenCalledTimes(1);
    const [url, op] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://messaging.twilio.com/v3/Indicators/Typing.json');
    expect(JSON.parse(op.body as string)).toEqual({
      channel: 'WHATSAPP',
      messageId: mensaje,
    });
    expect((op.headers as Record<string, string>).Authorization).toBe(
      'Basic ' + Buffer.from(`${cuenta}:token`).toString('base64'),
    );
  });

  it('no llama a Twilio con datos incompletos o raros', async () => {
    const f = jest.spyOn(global, 'fetch');
    await mostrarEscribiendo(undefined, 'token', mensaje);
    await mostrarEscribiendo(cuenta, undefined, mensaje);
    await mostrarEscribiendo(cuenta, 'token', 'SM123');
    await mostrarEscribiendo('otra', 'token', mensaje);
    expect(f).not.toHaveBeenCalled();
  });

  it('si Twilio falla, no lanza error', async () => {
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('sin red'));
    await expect(
      mostrarEscribiendo(cuenta, 'token', mensaje),
    ).resolves.toBeUndefined();
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response('no', { status: 500 }));
    await expect(
      mostrarEscribiendo(cuenta, 'token', mensaje),
    ).resolves.toBeUndefined();
  });
});
