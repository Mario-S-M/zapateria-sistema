/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument, @typescript-eslint/require-await, @typescript-eslint/no-unsafe-return -- dobles de prueba (repositorios y servicios falsos) */
import {
  buscarOpciones,
  colorDe,
  esDelPublico,
  extraerCriterios,
  FilaCatalogo,
  hayBusqueda,
} from './catalogo';
import { opcionElegida, WhatsappService } from './whatsapp.service';
import { CatalogoService } from './catalogo.service';
import {
  concordarColor,
  describir,
  PREFIJO_OPCION,
  salidasDeOpciones,
  zapatoDeBoton,
} from './opciones';
import {
  descargarImagen,
  interpretar,
  criteriosDeFoto,
  OpenAiVision,
} from './vision';
import { Plantillas, variablesDeBotones } from './plantillas';
import { SalidasService } from './salidas.service';
import { enviarContenido, enviarWhatsapp, esperarSalida } from './enviar';

const ID = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const COLORES = ['Negro', 'Negro/Gris', 'Café', 'Cafe/Beige', 'Rosa', 'Blanco'];

const fila = (
  n: number,
  nombre: string,
  categoria: string,
  color: string,
  talla: number,
  cantidad = 2,
  precio = 500,
): FilaCatalogo => ({
  zapatoId: ID(n),
  nombre,
  modelo: String(n),
  categoria,
  foto: `uploads/zapatos/${n}.jpg`,
  precioBase: precio,
  rangos: [],
  color,
  talla,
  cantidad,
});

const FILAS: FilaCatalogo[] = [
  fila(1, 'bota minera', 'Bota', 'Negro', 27, 3, 890),
  fila(1, 'bota minera', 'Bota', 'Negro', 28, 1, 890),
  fila(1, 'bota minera', 'Bota', 'Café', 27, 1, 890),
  fila(2, 'bota vaquera', 'Bota', 'Negro', 26, 2, 950),
  fila(2, 'bota vaquera', 'Bota', 'Negro', 28, 2, 950),
  fila(3, 'botin Gina', 'Formal', 'Negro', 25, 1, 700), // categoría Formal pero es botín
  fila(4, 'tenis veloz', 'Tennis', 'Blanco', 27, 4, 600),
  fila(5, 'sandalia flor', 'Sandalia', 'Rosa', 24, 1, 300),
  fila(6, 'bota agotada', 'Bota', 'Negro', 27, 0, 800), // sin existencias
];

describe('lectura de lo que pide el cliente', () => {
  it('entiende «una bota negra en 27»', () => {
    const c = extraerCriterios('Quiero una bota negra en 27', COLORES);
    expect(c.tipo).toBe('bota');
    expect(c.colorTexto).toBe('negra');
    expect(c.talla).toBe(27);
    expect(hayBusqueda(c)).toBe(true);
  });

  it('entiende sinónimos, acentos y «y medio»', () => {
    expect(
      extraerCriterios('busco botines cafés del 26 y medio', COLORES),
    ).toMatchObject({
      tipo: 'bota',
      talla: 26.5,
    });
    expect(extraerCriterios('TENIS blancos', COLORES).tipo).toBe('tenis');
    expect(extraerCriterios('unas sandalias rosas', COLORES).colorTexto).toBe(
      'rosas',
    );
    expect(extraerCriterios('bota de plástico', COLORES).tipo).toBe(
      'bota de plástico',
    );
  });

  it('sin tipo ni color no es una búsqueda', () => {
    expect(hayBusqueda(extraerCriterios('hola, buenas tardes', COLORES))).toBe(
      false,
    );
    expect(hayBusqueda(extraerCriterios('del 27', COLORES))).toBe(false);
  });

  it('reconoce cuál de las opciones eligió', () => {
    expect(opcionElegida('2')).toBe(2);
    expect(opcionElegida('la 3')).toBe(3);
    expect(opcionElegida('Quiero la segunda')).toBe(2);
    expect(opcionElegida('opción 1')).toBe(1);
    expect(opcionElegida('27')).toBeNull();
    expect(opcionElegida('hola')).toBeNull();
    expect(opcionElegida('la 16')).toBeNull();
  });

  it('colorDe devuelve el nombre del inventario', () => {
    expect(colorDe(COLORES, 'negr')).toBe('Negro');
    expect(colorDe(COLORES, 'zzz')).toBeNull();
    expect(colorDe(COLORES, null)).toBeNull();
  });
});

describe('búsqueda en el inventario', () => {
  const c = (texto: string) => extraerCriterios(texto, COLORES);

  it('encuentra lo que cumple todo, con existencias, sin repetir calzados', () => {
    const r = buscarOpciones(c('bota negra en 27'), FILAS);
    expect(r.nivel).toBe(0);
    expect(r.opciones.map((o) => o.zapatoId)).toEqual([ID(1)]);
    expect(r.opciones[0].conTalla).toBe(true);
    expect(r.opciones[0].colores).toEqual(['Negro']);
    expect(r.opciones[0].precio).toBe(890);
  });

  it('un botín de categoría «Formal» también cuenta como bota', () => {
    const r = buscarOpciones(c('bota negra'), FILAS);
    expect(r.opciones.map((o) => o.zapatoId).sort()).toEqual(
      [ID(1), ID(2), ID(3)].sort(),
    );
  });

  it('nunca ofrece lo que no tiene existencias', () => {
    const r = buscarOpciones(c('bota negra en 27'), FILAS);
    expect(r.opciones.map((o) => o.zapatoId)).not.toContain(ID(6));
  });

  it('si no hay en esa talla, ofrece la misma bota en otro color y luego otras tallas', () => {
    // No hay bota negra talla 25 salvo el botín; talla 24 no hay ninguna bota
    const sinTalla = buscarOpciones(c('bota negra en 29'), FILAS);
    expect(sinTalla.nivel).toBe(2); // sin la talla
    expect(sinTalla.opciones.length).toBeGreaterThan(0);
    const sinColor = buscarOpciones(c('bota rosa en 28'), FILAS);
    expect(sinColor.nivel).toBe(1); // sin el color, pero en esa talla
    expect(sinColor.opciones.every((o) => o.tallas.includes(28))).toBe(true);
  });

  it('con solo el tipo ofrece lo que haya; sin nada parecido dice -1', () => {
    expect(buscarOpciones(c('pantuflas'), FILAS).nivel).toBe(-1);
    expect(buscarOpciones(c('sandalias'), FILAS).nivel).toBe(0);
    const solo = buscarOpciones(
      { tipo: 'bota', color: null, colorTexto: null, talla: 40, publico: null },
      FILAS,
    );
    expect(solo.nivel).toBe(3);
  });

  it('muestra máximo 3 y dice cuántas más hay', () => {
    const muchas = Array.from({ length: 6 }, (_, i) =>
      fila(20 + i, `bota ${i}`, 'Bota', 'Negro', 27),
    );
    const r = buscarOpciones(c('bota negra'), muchas);
    expect(r.opciones).toHaveLength(3);
    expect(r.total).toBe(6);
  });
});

describe('mensajes con fotos y botones', () => {
  const url = (r: string) => `https://aragorn-system.com/${r}`;

  it('concuerda género y número del color', () => {
    expect(concordarColor('negro', true, false)).toBe('negra');
    expect(concordarColor('negro', true, true)).toBe('negras');
    expect(concordarColor('azul', true, true)).toBe('azules');
    expect(concordarColor('café', false, true)).toBe('cafés');
  });

  it('describe lo que busca', () => {
    expect(describir(extraerCriterios('bota negra en 27', COLORES))).toBe(
      'bota negra en talla 27',
    );
    expect(describir(extraerCriterios('tenis blancos', COLORES), true)).toBe(
      'tenis blancos',
    );
  });

  it('arma introducción, una foto por opción y los botones', () => {
    const c = extraerCriterios('una bota negra en 27', COLORES);
    const s = salidasDeOpciones(c, buscarOpciones(c, FILAS), 'texto', url);
    expect(s[0]).toMatchObject({ tipo: 'texto' });
    expect((s[0] as any).texto).toContain('bota negra en talla 27');
    const fotos = s.filter((x) => x.tipo === 'foto');
    expect(fotos).toHaveLength(1);
    expect((fotos[0] as any).mediaUrl).toBe(
      'https://aragorn-system.com/uploads/zapatos/1.jpg',
    );
    expect((fotos[0] as any).texto).toContain('✅ Sí tengo talla 27');
    expect((fotos[0] as any).texto).toContain('$890');
    const botones: any = s[s.length - 1];
    expect(botones.tipo).toBe('botones');
    expect(botones.botones).toHaveLength(1);
    expect(botones.botones[0].id).toBe(`${PREFIJO_OPCION}${ID(1)}`);
    expect(botones.botones[0].titulo).toBe('Quiero la 1');
  });

  it('desde una foto da las gracias y pregunta si busca algo como eso', () => {
    const c = {
      tipo: 'bota',
      color: 'negr',
      colorTexto: 'negro',
      talla: null,
      publico: null,
    };
    const s = salidasDeOpciones(c, buscarOpciones(c, FILAS), 'foto', url);
    expect((s[0] as any).texto).toContain('¡Gracias por compartir la foto!');
    expect((s[0] as any).texto).toContain('¿Estás buscando algo como esto?');
    expect((s[0] as any).texto).toContain('bota negra');
  });

  it('cuando no hay exacto, lo explica y ofrece alternativas', () => {
    const c = extraerCriterios('bota rosa en 28', COLORES);
    const s = salidasDeOpciones(c, buscarOpciones(c, FILAS), 'texto', url);
    expect((s[0] as any).texto).toContain('Mira');
    expect((s[0] as any).texto).toContain('otras opciones de color');
    expect((s[0] as any).texto).not.toMatch(/No tengo/i);
  });

  it('si pide un color que no hay, lo dice y ofrece lo que sí hay del mismo tipo', () => {
    const c = extraerCriterios('unos tenis negros', COLORES);
    const s = salidasDeOpciones(c, buscarOpciones(c, FILAS), 'texto', url);
    expect((s[0] as any).texto).toContain(
      'Mira, esto es lo que tengo en tenis',
    );
    expect((s[0] as any).texto).not.toMatch(/No tengo/i);
  });

  it('sin nada parecido no manda fotos ni botones', () => {
    const c = extraerCriterios('pantuflas', COLORES);
    const s = salidasDeOpciones(c, buscarOpciones(c, FILAS), 'texto', url);
    expect(s).toHaveLength(1);
  });

  it('los ids de los botones se validan', () => {
    expect(zapatoDeBoton(`${PREFIJO_OPCION}${ID(1)}`)).toBe(ID(1));
    expect(zapatoDeBoton('opc:../../x')).toBeNull();
    expect(zapatoDeBoton('otra:cosa')).toBeNull();
    expect(zapatoDeBoton(undefined)).toBeNull();
  });
});

describe('visión', () => {
  afterEach(() => jest.restoreAllMocks());

  it('solo acepta tipos y colores de las listas cerradas', () => {
    expect(
      interpretar(
        '{"esCalzado":true,"tipo":"bota","colores":["negro","fucsia","café"]}',
      ),
    ).toEqual({ esCalzado: true, tipo: 'bota', colores: ['negro', 'café'] });
    expect(
      interpretar('{"esCalzado":true,"tipo":"zepelin","colores":[]}')?.tipo,
    ).toBeNull();
    expect(interpretar('no es json')).toBeNull();
    expect(interpretar('{"esCalzado":"si"}')?.esCalzado).toBe(false);
  });

  it('pasa el resultado a criterios de búsqueda', () => {
    const c = criteriosDeFoto({
      esCalzado: true,
      tipo: 'bota',
      colores: ['negro', 'gris'],
    });
    expect(c).toMatchObject({
      tipo: 'bota',
      color: 'negr',
      colorTexto: 'negro',
      talla: null,
    });
  });

  it('solo descarga imágenes pequeñas desde Twilio', async () => {
    const f = jest.spyOn(global, 'fetch');
    expect(
      await descargarImagen(
        'http://api.twilio.com/x',
        'AC' + '1'.repeat(32),
        't',
      ),
    ).toBeNull();
    expect(
      await descargarImagen(
        'https://evil.example.com/x',
        'AC' + '1'.repeat(32),
        't',
      ),
    ).toBeNull();
    expect(
      await descargarImagen('no es url', 'AC' + '1'.repeat(32), 't'),
    ).toBeNull();
    expect(f).not.toHaveBeenCalled();
    f.mockResolvedValue(
      new Response(Buffer.from('imagen'), {
        status: 200,
        headers: { 'content-type': 'image/jpeg' },
      }),
    );
    const img = await descargarImagen(
      'https://api.twilio.com/2010/foto',
      'AC' + '1'.repeat(32),
      't',
    );
    expect(img?.mime).toBe('image/jpeg');
    f.mockResolvedValue(
      new Response('texto', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      }),
    );
    expect(
      await descargarImagen(
        'https://api.twilio.com/2010/foto',
        'AC' + '1'.repeat(32),
        't',
      ),
    ).toBeNull();
  });

  it('le manda a OpenAI la imagen sin guardarla y con respuesta estricta', async () => {
    const f = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          output: [
            {
              content: [
                {
                  type: 'output_text',
                  text: '{"esCalzado":true,"tipo":"tenis","colores":["blanco"]}',
                },
              ],
            },
          ],
        }),
        { status: 200 },
      ),
    );
    const r = await new OpenAiVision('clave').analizar({
      bytes: Buffer.from('x'),
      mime: 'image/png',
    });
    expect(r).toEqual({ esCalzado: true, tipo: 'tenis', colores: ['blanco'] });
    const cuerpo = JSON.parse(
      (f.mock.calls[0][1] as RequestInit).body as string,
    );
    expect(cuerpo.store).toBe(false);
    expect(cuerpo.text.format.strict).toBe(true);
    expect(cuerpo.input[1].content[1].image_url).toMatch(
      /^data:image\/png;base64,/,
    );
  });
});

describe('botones de Twilio', () => {
  afterEach(() => jest.restoreAllMocks());
  const cuenta = 'AC' + 'a'.repeat(32);

  it('arma las variables de la plantilla', () => {
    expect(
      variablesDeBotones('¿Cuál te gusta?', [
        { titulo: '1 · Bota minera 1', id: 'opc:a' },
        { titulo: '2 · Bota vaquera 2', id: 'opc:b' },
      ]),
    ).toEqual({
      '1': '¿Cuál te gusta?',
      '2': '1 · Bota minera 1',
      '3': '2 · Bota vaquera 2',
      '4': 'opc:a',
      '5': 'opc:b',
    });
  });

  it('busca la plantilla por nombre y solo crea la que falta', async () => {
    const f = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            contents: [
              {
                sid: 'HX' + '1'.repeat(32),
                friendly_name: 'otra_de_otro_proyecto',
              },
            ],
            meta: {},
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ sid: 'HX' + '2'.repeat(32) }), {
          status: 201,
        }),
      );
    const p = new Plantillas();
    expect(await p.botones(3, cuenta, 't')).toBe('HX' + '2'.repeat(32));
    const creacion = JSON.parse(
      (f.mock.calls[1][1] as RequestInit).body as string,
    );
    expect(creacion.friendly_name).toBe('zap_opciones_v1_3');
    expect(creacion.types['twilio/quick-reply'].actions).toHaveLength(3);
    // La segunda vez no vuelve a llamar a Twilio.
    expect(await p.botones(3, cuenta, 't')).toBe('HX' + '2'.repeat(32));
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('reutiliza la plantilla si ya existe', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          contents: [
            {
              sid: 'HX' + '3'.repeat(32),
              friendly_name: 'zap_opciones_v1_2',
            },
          ],
          meta: {},
        }),
        { status: 200 },
      ),
    );
    expect(await new Plantillas().botones(2, cuenta, 't')).toBe(
      'HX' + '3'.repeat(32),
    );
  });

  it('manda foto y botones con los datos correctos', async () => {
    const f = jest
      .spyOn(global, 'fetch')
      .mockImplementation(
        async () => new Response('{"sid":"SM1"}', { status: 201 }),
      );
    await enviarWhatsapp({
      accountSid: cuenta,
      token: 't',
      desde: 'whatsapp:+19787881580',
      para: 'whatsapp:+524431234567',
      texto: 'Mira',
      mediaUrl: 'https://aragorn-system.com/uploads/zapatos/1.jpg',
    });
    expect(
      new URLSearchParams(
        (f.mock.calls[0][1] as RequestInit).body as string,
      ).get('MediaUrl'),
    ).toBe('https://aragorn-system.com/uploads/zapatos/1.jpg');
    await enviarContenido({
      accountSid: cuenta,
      token: 't',
      desde: 'whatsapp:+19787881580',
      para: 'whatsapp:+524431234567',
      contentSid: 'HX' + '1'.repeat(32),
      variables: { '1': 'x' },
    });
    const c = new URLSearchParams(
      (f.mock.calls[1][1] as RequestInit).body as string,
    );
    expect(c.get('ContentSid')).toBe('HX' + '1'.repeat(32));
    expect(JSON.parse(c.get('ContentVariables')!)).toEqual({ '1': 'x' });
    await expect(
      enviarWhatsapp({
        accountSid: cuenta,
        token: 't',
        desde: 'whatsapp:+19787881580',
        para: 'whatsapp:+524431234567',
        texto: 'x',
        mediaUrl: 'http://x',
      }),
    ).rejects.toThrow();
  });
});

describe('emisor de mensajes', () => {
  const destino = {
    accountSid: 'AC' + 'a'.repeat(32),
    desde: 'whatsapp:+19787881580',
    para: 'whatsapp:+524431234567',
    conversacionId: 'c1',
  };
  beforeEach(() => {
    process.env.TWILIO_AUTH_TOKEN = 't';
  });

  const armar = () => {
    const chats: any = { registrarBot: jest.fn(async () => undefined) };
    const s = new SalidasService(chats);
    const orden: string[] = [];
    s.enviarTexto = async (m) => {
      orden.push(m.mediaUrl ? 'foto' : 'texto');
      return 'SM1';
    };
    s.enviarBotones = async () => {
      orden.push('botones');
      return 'SM2';
    };
    (s as any).plantillas = { botones: async () => 'HX' + '1'.repeat(32) };
    return { s, chats, orden };
  };

  it('manda en orden: introducción, fotos y botones, y deja constancia en el chat', async () => {
    const { s, chats, orden } = armar();
    await s.enviar(destino, [
      { tipo: 'texto', texto: 'Mira' },
      { tipo: 'foto', texto: '1️⃣ Bota', mediaUrl: 'https://x/1.jpg' },
      {
        tipo: 'botones',
        texto: '¿Cuál?',
        botones: [{ titulo: '1 · Bota', id: 'opc:a' }],
      },
    ]);
    expect(orden).toEqual(['texto', 'foto', 'botones']);
    expect(chats.registrarBot).toHaveBeenCalledTimes(3);
    expect(chats.registrarBot.mock.calls[1]).toEqual([
      'c1',
      '1️⃣ Bota',
      'https://x/1.jpg',
    ]);
  });

  it('si la foto falla, manda solo el texto; si los botones fallan, una lista numerada', async () => {
    const { s } = armar();
    const textos: string[] = [];
    s.enviarTexto = async (m) => {
      if (m.mediaUrl) throw new Error('Twilio respondió 400');
      textos.push(m.texto);
      return 'SM1';
    };
    s.enviarBotones = async () => {
      throw new Error('Twilio respondió 400');
    };
    await s.enviar(destino, [
      { tipo: 'foto', texto: '1️⃣ Bota', mediaUrl: 'https://x/1.jpg' },
      {
        tipo: 'botones',
        texto: '¿Cuál? Toca una opción 👇',
        botones: [
          { titulo: '1 · Bota', id: 'opc:a' },
          { titulo: '2 · Tenis', id: 'opc:b' },
        ],
      },
    ]);
    expect(textos[0]).toBe('1️⃣ Bota');
    expect(textos[1]).toContain(
      'Responde con el número de la opción que te guste',
    );
    expect(textos[1]).toContain('(1 o 2)');
  });

  it('un fallo no impide mandar el resto', async () => {
    const { s, orden } = armar();
    let n = 0;
    s.enviarTexto = async () => {
      if (n++ === 0) throw new Error('Twilio respondió 500');
      orden.push('texto');
      return 'SM';
    };
    await s.enviar(destino, [
      { tipo: 'texto', texto: 'a' },
      { tipo: 'texto', texto: 'b' },
    ]);
    expect(orden).toEqual(['texto']);
  });
});

describe('servicio de WhatsApp con búsqueda abierta, fotos y botones', () => {
  const zapatos = [1, 2, 3, 4].map((n) => ({
    id: ID(n),
    nombre: FILAS.find((f) => f.zapatoId === ID(n))!.nombre.split(' ')[0],
    modelo: String(n),
    precioPublico: 500,
    precioRangos: [],
  }));
  const armar = () => {
    const repoZapatos: any = {
      find: async () => zapatos,
      findOne: async ({ where }: any) =>
        zapatos.find((z) => z.id === where.id) ?? null,
    };
    const repoInv: any = {
      find: async ({ where }: any) =>
        FILAS.filter((f) => f.zapatoId === where.zapatoId).map((f) => ({
          talla: f.talla,
          cantidad: f.cantidad,
          color: f.color ? { nombre: f.color } : undefined,
        })),
    };
    const catalogo: any = {
      filas: async () => FILAS,
      colores: async () => COLORES,
      urlFoto: (r: string) => `https://aragorn-system.com/${r}`,
    };
    process.env.WHATSAPP_ESPERA_MS = '0';
    const s = new WhatsappService(
      repoZapatos,
      repoInv,
      catalogo as CatalogoService,
    );
    s.ia = null;
    return s;
  };
  const textoDe = (r: unknown) =>
    typeof r === 'string' ? r : (r as any[]).map((x) => x.texto).join('\n');

  it('«una bota negra en 27» devuelve opciones con foto y botones, presentándose', async () => {
    const s = armar();
    const r = await s.recibir('Quiero una bota negra en 27', 'whatsapp:+521');
    expect(Array.isArray(r)).toBe(true);
    const lista = r as any[];
    expect(lista[0].texto).toContain('Soy el asistente virtual');
    expect(lista.some((x) => x.tipo === 'foto')).toBe(true);
    expect(lista[lista.length - 1].tipo).toBe('botones');
  });

  it('al tocar un botón sigue la conversación con la talla ya dicha', async () => {
    const s = armar();
    await s.recibir('bota negra en 27', 'whatsapp:+521');
    const r = await s.recibirBoton(
      `${PREFIJO_OPCION}${ID(1)}`,
      '1 · bota 1',
      'whatsapp:+521',
    );
    // Hay ese número y color: lo dice y ofrece pedirlo con botones.
    expect(textoDe(r)).toContain('Sí tenemos talla 27');
    expect(textoDe(r)).toContain('Negro');
    const botones = (r as any[]).find((x) => x.tipo === 'botones') as {
      botones: { titulo: string }[];
    };
    expect(botones.botones.map((b) => b.titulo)).toEqual([
      'Quiero pedirlo',
      'Seguir viendo',
    ]);
  });

  it('también se puede elegir escribiendo «la 1» o «la primera»', async () => {
    const s = armar();
    await s.recibir('bota negra en 27', 'whatsapp:+521');
    const r = await s.recibir('la primera', 'whatsapp:+521');
    expect(textoDe(r)).toContain('Sí tenemos talla 27');
  });

  it('un modelo por nombre sigue funcionando como antes', async () => {
    const s = armar();
    const r = await s.recibir('tenis 4', 'whatsapp:+522');
    expect(textoDe(r)).toMatch(/color/i);
  });

  it('una foto de bota negra ofrece opciones parecidas', async () => {
    const s = armar();
    process.env.TWILIO_AUTH_TOKEN = 't';
    s.descargar = async () => ({ bytes: Buffer.from('x'), mime: 'image/jpeg' });
    s.vision = {
      analizar: async () => ({
        esCalzado: true,
        tipo: 'bota',
        colores: ['negro'],
      }),
    };
    const r = (await s.recibirFoto(
      { url: 'https://api.twilio.com/x', accountSid: 'AC' + '1'.repeat(32) },
      'whatsapp:+523',
    )) as any[];
    expect(r[0].texto).toContain('¡Gracias por compartir la foto!');
    expect(r[0].texto).toContain('¿Estás buscando algo como esto?');
    expect(r.some((x) => x.tipo === 'foto')).toBe(true);
  });

  it('una foto con «en 27» confirma esa talla', async () => {
    const s = armar();
    process.env.TWILIO_AUTH_TOKEN = 't';
    s.descargar = async () => ({ bytes: Buffer.from('x'), mime: 'image/jpeg' });
    s.vision = {
      analizar: async () => ({
        esCalzado: true,
        tipo: 'bota',
        colores: ['negro'],
      }),
    };
    const r = (await s.recibirFoto(
      {
        url: 'https://api.twilio.com/x',
        accountSid: 'AC' + '1'.repeat(32),
        texto: 'en 27',
      },
      'whatsapp:+524',
    )) as any[];
    expect(r.find((x) => x.tipo === 'foto').texto).toContain(
      '✅ Sí tengo talla 27',
    );
  });

  it('si no se puede ver la foto, da las gracias con amabilidad y pide el dato', async () => {
    const s = armar();
    process.env.TWILIO_AUTH_TOKEN = 't';
    s.descargar = async () => ({ bytes: Buffer.from('x'), mime: 'image/jpeg' });
    s.vision = {
      analizar: async () => ({ esCalzado: false, tipo: null, colores: [] }),
    };
    const sin = await s.recibirFoto(
      { url: 'https://api.twilio.com/x', accountSid: 'AC' + '1'.repeat(32) },
      'whatsapp:+525',
    );
    expect(textoDe(sin)).toContain('¡Gracias por compartir la foto!');
    expect(textoDe(sin)).toContain('¿Me cuentas qué tipo de calzado');
    s.vision = null;
    expect(
      textoDe(
        await s.recibirFoto(
          { url: 'x', accountSid: 'AC' + '1'.repeat(32) },
          'whatsapp:+526',
        ),
      ),
    ).toContain('¿Me cuentas');
  });

  it('si falla la visión, no se cae: contesta con amabilidad', async () => {
    const s = armar();
    process.env.TWILIO_AUTH_TOKEN = 't';
    s.descargar = async () => ({ bytes: Buffer.from('x'), mime: 'image/jpeg' });
    s.vision = {
      analizar: async () => {
        throw new Error('OpenAI respondió 500');
      },
    };
    const r = await s.recibirFoto(
      { url: 'https://api.twilio.com/x', accountSid: 'AC' + '1'.repeat(32) },
      'whatsapp:+527',
    );
    expect(textoDe(r)).toContain('¡Gracias por compartir la foto!');
  });

  it('limita cuántas fotos se analizan por cliente y hora', async () => {
    const s = armar();
    process.env.TWILIO_AUTH_TOKEN = 't';
    s.descargar = async () => ({ bytes: Buffer.from('x'), mime: 'image/jpeg' });
    const analizar = jest.fn(async () => ({
      esCalzado: true,
      tipo: 'bota',
      colores: ['negro'],
    }));
    s.vision = { analizar };
    for (let i = 0; i < 9; i++) {
      await s.recibirFoto(
        { url: 'https://api.twilio.com/x', accountSid: 'AC' + '1'.repeat(32) },
        'whatsapp:+528',
      );
    }
    expect(analizar).toHaveBeenCalledTimes(6);
  });
});

describe('«zapato de dama para fiesta» (caso real) y nombres con varios modelos', () => {
  const FILAS2: FilaCatalogo[] = [
    fila(31, 'Sandalia Crock Dama', 'Sandalia', 'Rosa', 24),
    fila(32, 'Pantufla Dama Afelpada', 'Pantufla', 'Rosa', 24),
    fila(33, 'zapatilla dobdies', 'Formal', 'Negro', 24),
    fila(34, 'Paola', 'Formal', 'Vino', 25),
    fila(35, 'botin Gina', 'Formal', 'Negro', 25),
    fila(36, 'spook', 'Tennis', 'Blanco', 26),
    fila(37, 'spook', 'Tennis', 'Negro', 27),
  ];
  const armar2 = () => {
    const ids = [...new Set(FILAS2.map((f) => f.zapatoId))];
    const zapatos = ids.map((id) => {
      const f = FILAS2.find((x) => x.zapatoId === id)!;
      return {
        id,
        nombre: f.nombre,
        modelo: f.modelo,
        precioPublico: 500,
        precioRangos: [],
      };
    });
    const repoZapatos: any = {
      find: async () => zapatos,
      findOne: async ({ where }: any) =>
        zapatos.find((z) => z.id === where.id) ?? null,
    };
    const repoInv: any = {
      find: async ({ where }: any) =>
        FILAS2.filter((f) => f.zapatoId === where.zapatoId).map((f) => ({
          talla: f.talla,
          cantidad: f.cantidad,
          color: { nombre: f.color },
        })),
    };
    const catalogo: any = {
      filas: async () => FILAS2,
      colores: async () => ['Rosa', 'Negro', 'Vino', 'Blanco'],
      urlFoto: (r: string) => `https://aragorn-system.com/${r}`,
    };
    process.env.WHATSAPP_ESPERA_MS = '0';
    const s = new WhatsappService(
      repoZapatos,
      repoInv,
      catalogo as CatalogoService,
    );
    s.ia = null;
    return s;
  };

  it('«dama», «fiesta» y «vestido» no cuentan como nombre de modelo', () => {
    const c = extraerCriterios(
      'Ayúdame, quiero un zapato de dama como para usar en fiesta o con vestido',
      COLORES,
    );
    expect(c.tipo).toBe('formal');
  });

  it('ofrece calzado de vestir con foto y NO una pantufla ni una sandalia', async () => {
    const s = armar2();
    const q1 = await s.recibir(
      'Ayúdame, quiero un zapato de dama como para usar en fiesta o con vestido',
      'whatsapp:+521',
    );
    // Antes de ofrecer nada, pregunta numeración y luego color.
    expect(typeof q1).toBe('string');
    expect(q1 as string).toMatch(/¿En qué número/);
    const q2 = await s.recibir('24', 'whatsapp:+521');
    expect(typeof q2).toBe('string');
    expect(q2 as string).toMatch(/color/i);
    const r = (await s.recibir('cualquiera', 'whatsapp:+521')) as any[];
    expect(Array.isArray(r)).toBe(true);
    const fotos = r
      .filter((x) => x.tipo === 'foto')
      .map((x) => x.texto)
      .join('\n');
    expect(fotos).toMatch(/zapatilla dobdies|Paola|botin Gina/);
    expect(fotos).not.toMatch(/Pantufla|Sandalia/);
    expect(r[r.length - 1].tipo).toBe('botones');
    expect(r.some((x) => /calzado de vestir/.test(x.texto ?? ''))).toBe(true);
  });

  it('«tacones para una boda» también lleva a calzado de vestir', async () => {
    const s = armar2();
    const q = await s.recibir('busco tacones para una boda', 'whatsapp:+522');
    expect(q as string).toMatch(/¿En qué número/);
    // «Cualquiera» no sirve como número: se vuelve a pedir.
    const otra = await s.recibir('cualquiera', 'whatsapp:+522');
    expect(otra as string).toMatch(/Necesito el número/);
    await s.recibir('24', 'whatsapp:+522');
    const r = (await s.recibir('cualquiera', 'whatsapp:+522')) as any[];
    expect(r.filter((x) => x.tipo === 'foto').length).toBeGreaterThan(0);
  });

  it('un nombre que sigue funcionando: «pantufla dama afelpada»', async () => {
    const r = await armar2().recibir('pantufla dama afelpada', 'whatsapp:+523');
    const texto =
      typeof r === 'string' ? r : (r as any[]).map((x) => x.texto).join('\n');
    expect(texto).toMatch(/Pantufla/);
  });

  it('varios modelos con el mismo nombre se muestran con fotos y botones', async () => {
    const s = armar2();
    const r = (await s.recibir('spook', 'whatsapp:+524')) as any[];
    expect(
      r.some((x) => /varios modelos con ese nombre/.test(x.texto ?? '')),
    ).toBe(true);
    expect(r.filter((x) => x.tipo === 'foto')).toHaveLength(2);
    expect(r[r.length - 1].tipo).toBe('botones');
    expect(r[r.length - 1].botones).toHaveLength(2);
  });

  it('después de ver opciones, «en negro» afina sin volver a preguntar número ni color', async () => {
    const s = armar2();
    await s.recibir('busco tacones para una boda', 'whatsapp:+5210');
    await s.recibir('24', 'whatsapp:+5210');
    const primeras = await s.recibir('cualquiera', 'whatsapp:+5210');
    expect(Array.isArray(primeras)).toBe(true);
    const afinadas = await s.recibir('mejor en negro', 'whatsapp:+5210');
    expect(Array.isArray(afinadas)).toBe(true);
    const texto = (afinadas as any[]).map((x) => x.texto ?? '').join('\n');
    expect(texto).not.toMatch(/¿En qué número|¿Algún color/);
    expect(texto).toContain('¿O buscabas algo diferente?');
  });

  it('pedir otra cosa («para niño» tras «para niña 16») empieza de nuevo y pregunta el número', async () => {
    const s = armar2();
    await s.recibir('zapatos para niña', 'whatsapp:+5211');
    await s.recibir('24', 'whatsapp:+5211');
    await s.recibir('cualquiera', 'whatsapp:+5211');
    const q = await s.recibir('zapatos para niño', 'whatsapp:+5211');
    expect(typeof q).toBe('string');
    expect(q as string).toMatch(/¿En qué número/);
  });

  it('para niños pregunta niña o niño antes del número y no acepta «cualquiera»', async () => {
    const s = armar2();
    const q1 = await s.recibir('quiero zapatos para niños', 'whatsapp:+529');
    expect(q1 as string).toMatch(/niña o para niño/);
    const q2 = await s.recibir('cualquiera', 'whatsapp:+529');
    expect(q2 as string).toMatch(/Necesito saber para quién/);
    const q3 = await s.recibir('niña', 'whatsapp:+529');
    expect(q3 as string).toMatch(/número/);
  });
});

describe('público deducido por tallas, orden de envío y botones', () => {
  it('deduce dama, caballero e infantil por las tallas', () => {
    expect(esDelPublico([13, 15, 21.5], 'infantil')).toBe(true);
    expect(esDelPublico([23, 24, 25, 26], 'infantil')).toBe(false);
    expect(esDelPublico([23, 24, 25, 26], 'dama')).toBe(true);
    expect(esDelPublico([12, 13, 14.5], 'dama')).toBe(false);
    expect(esDelPublico([26, 27, 28, 29], 'dama')).toBe(false);
    expect(esDelPublico([26, 27, 28, 29], 'caballero')).toBe(true);
    expect(esDelPublico([22, 23, 24], 'caballero')).toBe(false);
    expect(esDelPublico([], 'dama')).toBe(false);
  });

  it('lee el público del mensaje y no lo pierde al relajar la búsqueda', () => {
    const c = extraerCriterios('zapato de dama para fiesta', COLORES);
    expect(c.publico).toBe('dama');
    expect(c.tipo).toBe('formal');
    expect(extraerCriterios('zapatos para niña', COLORES).publico).toBe(
      'infantil',
    );
    expect(extraerCriterios('botas de hombre', COLORES).publico).toBe(
      'caballero',
    );
    expect(hayBusqueda(extraerCriterios('algo para dama', COLORES))).toBe(true);
  });

  const filasMixtas: FilaCatalogo[] = [
    // de bebé y de niña
    ...[12, 13, 14].map((t) => fila(41, 'Danna pao', 'Formal', 'Negro', t)),
    ...[13, 17, 21.5].map((t) =>
      fila(42, 'Zapatilla dobdies', 'Formal', 'Beige', t),
    ),
    // de dama
    ...[23, 24, 25, 26].map((t) =>
      fila(43, 'Naomi Lizeth', 'Formal', 'Negro', t),
    ),
    // de caballero
    ...[26, 27, 28, 29].map((t) => fila(44, 'Oxford', 'Formal', 'Negro', t)),
  ];

  it('«zapato de dama para fiesta» no ofrece calzado de bebé, niña ni caballero', () => {
    const c = extraerCriterios('zapato de dama para fiesta', COLORES);
    const r = buscarOpciones(c, filasMixtas);
    expect(r.opciones.map((o) => o.zapatoId)).toEqual([ID(43)]);
    expect(r.total).toBe(1);
  });

  it('«zapatos para niña» solo ofrece lo infantil', () => {
    const c = extraerCriterios('zapatos formales para niña', COLORES);
    expect(
      buscarOpciones(c, filasMixtas)
        .opciones.map((o) => o.zapatoId)
        .sort(),
    ).toEqual([ID(41), ID(42)].sort());
  });

  it('el mensaje dice a quién va dirigido', () => {
    const c = extraerCriterios('zapato de dama para fiesta', COLORES);
    const s = salidasDeOpciones(
      c,
      buscarOpciones(c, filasMixtas),
      'texto',
      (r) => `https://x/${r}`,
    );
    expect((s[0] as any).texto).toContain('para dama');
  });

  it('los botones dicen «Quiero la N», igual que el número de cada foto', () => {
    const c = extraerCriterios('bota negra', COLORES);
    const s = salidasDeOpciones(
      c,
      buscarOpciones(c, FILAS),
      'texto',
      (r) => `https://x/${r}`,
    );
    const ultimo = s[s.length - 1];
    if (ultimo.tipo !== 'botones') throw new Error('faltan los botones');
    const titulos = ultimo.botones.map((b) => b.titulo);
    expect(titulos).toEqual(titulos.map((_, i) => `Quiero la ${i + 1}`));
    expect(titulos.every((t) => t.length <= 20)).toBe(true);
  });

  it('manda cada mensaje solo cuando el anterior ya salió, para que lleguen en orden', async () => {
    process.env.TWILIO_AUTH_TOKEN = 't';
    const eventos: string[] = [];
    const chats: any = { registrarBot: jest.fn(async () => undefined) };
    const s = new SalidasService(chats);
    s.enviarTexto = async (m) => {
      eventos.push(`envía ${m.mediaUrl ? 'foto' : 'texto'}`);
      return 'SM' + 'a'.repeat(32);
    };
    s.enviarBotones = async () => {
      eventos.push('envía botones');
      return 'SM' + 'b'.repeat(32);
    };
    (s as any).plantillas = { botones: async () => 'HX' + '1'.repeat(32) };
    s.esperar = async (_a, _t, sid) => {
      eventos.push(`espera ${sid.slice(0, 3)}`);
    };
    await s.enviar(
      {
        accountSid: 'AC' + 'a'.repeat(32),
        desde: 'whatsapp:+19787881580',
        para: 'whatsapp:+524431234567',
        conversacionId: null,
      },
      [
        { tipo: 'texto', texto: 'Mira' },
        { tipo: 'foto', texto: '1', mediaUrl: 'https://x/1.jpg' },
        { tipo: 'foto', texto: '2', mediaUrl: 'https://x/2.jpg' },
        {
          tipo: 'botones',
          texto: '¿Cuál?',
          botones: [{ titulo: 'Quiero la 1', id: 'opc:a' }],
        },
      ],
    );
    expect(eventos).toEqual([
      'envía texto',
      'espera SMa',
      'envía foto',
      'espera SMa',
      'envía foto',
      'espera SMa',
      'envía botones',
      'espera SMb',
    ]);
  });

  it('la espera termina cuando Twilio dice «sent» y no se atora si algo falla', async () => {
    const sid = 'SM' + 'c'.repeat(32);
    const respuestas = ['queued', 'sending', 'sent'];
    const f = jest.spyOn(global, 'fetch').mockImplementation(
      async () =>
        new Response(JSON.stringify({ status: respuestas.shift() }), {
          status: 200,
        }),
    );
    await esperarSalida('AC' + 'a'.repeat(32), 't', sid, 5000, 5);
    expect(f).toHaveBeenCalledTimes(3);
    f.mockImplementation(async () => {
      throw new Error('sin red');
    });
    const t0 = Date.now();
    await esperarSalida('AC' + 'a'.repeat(32), 't', sid, 60, 5);
    expect(Date.now() - t0).toBeLessThan(500);
    f.mockRestore();
    await esperarSalida('AC' + 'a'.repeat(32), 't', 'no-es-un-sid'); // no consulta nada
  });
});
