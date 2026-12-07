import { armarFicha } from '../publicacion/ficha';
import {
  bandas,
  buscarModelos,
  leerColor,
  leerRango,
  leerTalla,
  Memoria,
  pasoConversacion,
  pideUbicacion,
  respuestaProducto,
  SIN_RESULTADO,
  UBICACION,
} from './consulta';
import { Contextos, paginaDe } from './contexto';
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

  it('si no hay esa talla en ese color, dice dónde sí la hay', () => {
    const r = dar('karemboo 090 talla 18 cafe');
    expect(r).toContain('En Cafe/Beige el 18 no lo tengo');
    expect(r).toContain('sí lo tengo en: Negro/Gris');
  });

  it('con solo el color pregunta la numeración', () => {
    const r = dar('Hola, me interesa la bota Karemboo 090 color Negro/Gris');
    expect(r).toContain('en Negro/Gris');
    expect(r).toContain('¡muy buena elección!');
    expect(r).toContain('Tengo las tallas: 18');
    expect(r).toContain('¿Cuál es tu número?');
  });

  it('sin color identifica el modelo y pregunta el color', () => {
    const r = dar('karemboo 090');
    expect(r).toContain('ya identifiqué cuál es');
    expect(r).toContain('• Cafe/Beige');
    expect(r).toContain('• Negro/Gris');
    expect(r).toContain('¿Cuál te gusta más?');
    expect(dar('karemboo 090 color rojo')).toContain('• Cafe/Beige');
  });

  it('nunca da la dirección por su cuenta', () => {
    for (const t of [
      'karemboo 090',
      'karemboo 090 cafe',
      'karemboo 090 talla 15 cafe',
      'karemboo 090 talla 18 cafe',
    ]) {
      expect(dar(t)).not.toContain('Plan de Ayala');
      expect(dar(t)).not.toContain('Te esperamos');
    }
    expect(SIN_RESULTADO).not.toContain('Plan de Ayala');
    expect(pideUbicacion('¿Dónde están ubicados?')).toBe(true);
    expect(pideUbicacion('karemboo 090 talla 16')).toBe(false);
    expect(UBICACION).toContain('Plan de Ayala');
  });
});

describe('conversación guiada', () => {
  const todas = [13, 13.5, 14, 14.5, 15, 15.5, 16.5, 17, 17.5, 18, 18.5, 19];
  const grande = armarFicha(
    [
      ...todas.map((talla) => ({ talla, cantidad: 1, color: 'Café/Beige' })),
      ...[16, 16.5].map((talla) => ({
        talla,
        cantidad: 1,
        color: 'Negro/Gris',
      })),
    ],
    [],
    360,
  );
  const paso = (
    texto: string,
    memoria: Memoria | null = null,
    pagina: string | null = null,
  ) => pasoConversacion(productos[0], grande, [], 360, texto, memoria, pagina);

  it('agrupa las numeraciones y entiende rangos y «y medio»', () => {
    expect(bandas([15, 16, 17])).toBeNull();
    expect(bandas(todas)).toEqual(['13 a 14.5', '15 a 17', '17.5 a 19']);
    expect(leerRango('de 15 al 17', '090')).toEqual({ desde: 15, hasta: 17 });
    expect(leerRango('karemboo 090', '090')).toBeNull();
    expect(leerTalla('la 16 y medio', '090')).toBe(16.5);
  });

  it('con el color pregunta por grupos de numeración', () => {
    const r = paso('karemboo 090 café');
    expect(r.guiada).toBe(true);
    expect(r.color).toBe('Café/Beige');
    expect(r.texto).toContain('¿En qué numeración la buscas?');
    expect(r.texto).toContain('• 13 a 14.5');
  });

  it('con un rango dice los números exactos de ese rango', () => {
    const r = paso('15 al 17', { color: 'Café/Beige', linkEnviado: false });
    expect(r.texto).toContain(
      'En ese rango en Café/Beige tengo: 15, 15.5, 16.5, 17',
    );
    expect(r.texto).toContain('¿Cuál es tu número?');
  });

  it('si hay el número en algún color, dice en cuáles', () => {
    const r = paso('el 16', null);
    expect(r.texto).toContain('Sí tenemos talla 16 en: Negro/Gris');
  });

  it('si no hay el número en ningún color, ofrece el cercano con sus colores', () => {
    const r = paso('el 20', null);
    expect(r.guiada).toBe(false);
    expect(r.texto).toContain('El 20 no lo tengo por ahora');
    expect(r.texto).toContain('• 19 — $360 (Café/Beige)');
    expect(r.texto).toContain('¿Te late alguna de esas opciones?');
  });

  it('con color elegido ofrece el mismo número en otros colores y los cercanos', () => {
    const r = paso('el 16', { color: 'Café/Beige', linkEnviado: false });
    expect(r.texto).toContain(
      'En Café/Beige el 16 no lo tengo, pero ese mismo número sí lo tengo en: Negro/Gris',
    );
    expect(r.texto).toContain('• 15.5');
    expect(r.texto).toContain('• 16.5');
  });

  it('manda el link de la página solo al identificar el modelo o si lo piden', () => {
    const url = 'https://karemboo.aragorn-system.com';
    const primero = paso('karemboo 090', null, url);
    expect(primero.texto).toContain(url);
    expect(primero.linkEnviado).toBe(true);
    const despues = paso('café', { color: null, linkEnviado: true }, url);
    expect(despues.texto).not.toContain('http');
    const pidio = paso(
      '¿tienes fotos?',
      { color: 'Café/Beige', linkEnviado: true },
      url,
    );
    expect(pidio.texto).toContain(url);
    expect(paso('quiero ver fotos', null, null).texto).toContain(
      'no tengo una página',
    );
    expect(paginaDe(productos[0])).toBe(url);
    expect(paginaDe(productos[2])).toBeNull();
  });

  it('si cambia de color, conserva la talla que ya había pedido', () => {
    const r = paso('¿y en negro?', {
      color: 'Café/Beige',
      linkEnviado: true,
      talla: 16,
    });
    expect(r.texto).toContain('Sí tenemos talla 16 en Negro/Gris');
    expect(r.talla).toBe(16);
  });

  it('agradecer no reinicia la conversación', () => {
    const r = paso('gracias', { color: 'Café/Beige', linkEnviado: true });
    expect(r.texto).toContain('¡Con gusto!');
  });

  it('el contexto caduca solo', () => {
    const c = new Contextos(1000);
    c.set('a', { zapatoId: '1', color: null, linkEnviado: false }, 0);
    expect(c.get('a', 500)?.zapatoId).toBe('1');
    expect(c.get('a', 2000)).toBeUndefined();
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
    expect(saludo).toContain('¿Estás buscando algún calzado en especial?');
    expect(saludo).not.toContain('Por ejemplo');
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
