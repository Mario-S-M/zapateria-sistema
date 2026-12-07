/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument, @typescript-eslint/require-await, @typescript-eslint/no-unsafe-return -- dobles de prueba (repositorios y servicios falsos) */
import { ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { ChatsService, EventoChat, nombreOperador } from './chats.service';
import { enviarWhatsapp } from './enviar';
import { firmaTwilio } from './firma';
import { WhatsappController } from './whatsapp.controller';

/** Repositorio en memoria con lo mínimo que usa ChatsService. */
class RepoFalso<T extends { id?: string }> {
  filas: T[] = [];
  borrados: unknown[] = [];
  private n = 0;
  create(x: Partial<T>) {
    return { ...x } as T;
  }
  async save(x: T) {
    const fila = x as T & { createdAt?: Date };
    if (!fila.id) {
      fila.id = `00000000-0000-4000-8000-${String(++this.n).padStart(12, '0')}`;
      fila.createdAt ??= new Date(Date.now() + this.n);
    }
    if (!this.filas.includes(x)) this.filas.push(x);
    return x;
  }
  async findOne(op: { where: Record<string, unknown> }) {
    return (
      this.filas.find((f) =>
        Object.entries(op.where).every(
          ([k, v]) => (f as Record<string, unknown>)[k] === v,
        ),
      ) ?? null
    );
  }
  async find(op: {
    where?: Record<string, unknown>;
    order?: Record<string, 'ASC' | 'DESC'>;
    take?: number;
  }) {
    let r = this.filas.filter((f) =>
      Object.entries(op.where ?? {}).every(([k, v]) =>
        typeof v === 'object' && v !== null
          ? true
          : (f as Record<string, unknown>)[k] === v,
      ),
    );
    const [campo, sentido] = Object.entries(op.order ?? {})[0] ?? [];
    if (campo) {
      r = [...r].sort((a, b) => {
        const x = +((a as unknown as Record<string, Date>)[campo] ?? 0);
        const y = +((b as unknown as Record<string, Date>)[campo] ?? 0);
        return sentido === 'DESC' ? y - x : x - y;
      });
    }
    return r.slice(0, op.take ?? r.length);
  }
  async delete(criterio: unknown) {
    this.borrados.push(criterio);
  }
}

const nuevoServicio = () => {
  const convs = new RepoFalso<any>();
  const msgs = new RepoFalso<any>();
  const fotos = new RepoFalso<any>();
  const s = new ChatsService(convs as any, msgs as any, fotos as any);
  const eventos: EventoChat[] = [];
  s.eventos.subscribe((e) => eventos.push(e));
  const enviados: any[] = [];
  s.enviar = async (m) => {
    enviados.push(m);
    return 'SM' + 'a'.repeat(32);
  };
  return { s, convs, msgs, fotos, eventos, enviados };
};

const cliente = {
  telefono: 'whatsapp:+524431234567',
  nombre: 'Ana',
  miNumero: 'whatsapp:+19787881580',
  accountSid: 'AC' + '1'.repeat(32),
};

describe('chats de WhatsApp', () => {
  beforeEach(() => {
    process.env.TWILIO_AUTH_TOKEN = 'token-de-prueba';
  });

  it('el nombre del operador sale de la sesión', () => {
    expect(nombreOperador({ nombre: 'María · iPhone de María' })).toBe('María');
    expect(nombreOperador({ nombre: 'Mario' })).toBe('Mario');
    expect(nombreOperador(undefined)).toBe('Operador');
  });

  it('guarda el mensaje del cliente, cuenta no leídos y avisa en vivo', async () => {
    const { s, eventos, msgs } = nuevoServicio();
    const c = await s.registrarEntrante({ ...cliente, texto: 'Hola' });
    await s.registrarEntrante({ ...cliente, texto: 'Busco botas' });
    expect(c.noLeidos).toBe(2);
    expect(msgs.filas.map((m) => m.texto)).toEqual(['Hola', 'Busco botas']);
    expect(eventos.filter((e) => e.tipo === 'mensaje')).toHaveLength(2);
    const lista = await s.listar();
    expect(lista).toHaveLength(1);
    expect(lista[0].telefono).toBe('+524431234567');
    expect(lista[0].puedeResponder).toBe(true);
    expect(lista[0].modo).toBe('bot');
  });

  it('lo que contesta el bot queda en el chat', async () => {
    const { s, eventos } = nuevoServicio();
    const c = await s.registrarEntrante({ ...cliente, texto: 'Hola' });
    await s.registrarBot(c.id, '¡Hola! Soy el asistente');
    const historial = await s.mensajesDe(c.id);
    expect(historial.map((m) => m.autor)).toEqual(['cliente', 'bot']);
    expect(c.noLeidos).toBe(0);
    s.botEscribiendo(c.id, true);
    expect(eventos[eventos.length - 1]).toEqual({
      tipo: 'bot',
      conversacionId: c.id,
      escribiendo: true,
    });
  });

  it('el operador toma el chat y lo devuelve al bot', async () => {
    const { s } = nuevoServicio();
    const c = await s.registrarEntrante({ ...cliente, texto: 'Hola' });
    const tomada = await s.tomar(c.id, 'María');
    expect(tomada.modo).toBe('operador');
    expect(tomada.operador).toBe('María');
    expect(await s.modoDe(c.id)).toBe('operador');
    const devuelta = await s.devolver(c.id);
    expect(devuelta.modo).toBe('bot');
    expect(devuelta.operador).toBeNull();
  });

  it('si el operador lleva horas sin escribir, el bot retoma al llegar un mensaje', async () => {
    const { s } = nuevoServicio();
    const c = await s.registrarEntrante({ ...cliente, texto: 'Hola' });
    await s.tomar(c.id, 'María');
    c.operadorActivoEn = new Date(Date.now() - 5 * 3600000);
    const otra = await s.registrarEntrante({
      ...cliente,
      texto: '¿Siguen ahí?',
    });
    expect(otra.modo).toBe('bot');
    expect(otra.operador).toBeNull();
  });

  it('el operador contesta por Twilio y el chat queda a su nombre', async () => {
    const { s, enviados, eventos } = nuevoServicio();
    const c = await s.registrarEntrante({ ...cliente, texto: 'Hola' });
    const m = await s.enviarComoOperador(c.id, ' Con gusto te ayudo ', 'María');
    expect(enviados).toEqual([
      {
        accountSid: cliente.accountSid,
        token: 'token-de-prueba',
        desde: 'whatsapp:+19787881580',
        para: 'whatsapp:+524431234567',
        texto: 'Con gusto te ayudo',
      },
    ]);
    expect(m.autor).toBe('operador');
    expect(m.operador).toBe('María');
    expect(await s.modoDe(c.id)).toBe('operador');
    expect(eventos[eventos.length - 1].tipo).toBe('mensaje');
  });

  it('no deja contestar con texto libre después de 24 horas', async () => {
    const { s, enviados } = nuevoServicio();
    const c = await s.registrarEntrante({ ...cliente, texto: 'Hola' });
    c.ultimoEntranteEn = new Date(Date.now() - 25 * 3600000);
    await expect(
      s.enviarComoOperador(c.id, 'Hola', 'María'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(enviados).toHaveLength(0);
    expect((await s.listar())[0].puedeResponder).toBe(false);
  });

  it('rechaza mensajes vacíos y avisa si Twilio no está configurado', async () => {
    const { s } = nuevoServicio();
    const c = await s.registrarEntrante({ ...cliente, texto: 'Hola' });
    await expect(
      s.enviarComoOperador(c.id, '   ', 'María'),
    ).rejects.toBeInstanceOf(ConflictException);
    delete process.env.TWILIO_AUTH_TOKEN;
    await expect(
      s.enviarComoOperador(c.id, 'Hola', 'María'),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('si Twilio falla, no se guarda un mensaje que no salió', async () => {
    const { s, msgs } = nuevoServicio();
    const c = await s.registrarEntrante({ ...cliente, texto: 'Hola' });
    s.enviar = async () => {
      throw new Error('Twilio respondió 500');
    };
    await expect(
      s.enviarComoOperador(c.id, 'Hola', 'María'),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(msgs.filas.filter((m) => m.autor === 'operador')).toHaveLength(0);
  });

  it('por defecto el historial NO se borra nunca (auditoría)', async () => {
    delete process.env.WHATSAPP_RETENCION_DIAS;
    const { s, convs, msgs, fotos } = nuevoServicio();
    await s.limpiar();
    expect(msgs.borrados).toHaveLength(0);
    expect(convs.borrados).toHaveLength(0);
    expect(fotos.borrados).toHaveLength(0);
    process.env.WHATSAPP_RETENCION_DIAS = '0';
    await s.limpiar();
    expect(msgs.borrados).toHaveLength(0);
  });

  it('solo borra si se configura una retención', async () => {
    process.env.WHATSAPP_RETENCION_DIAS = '30';
    try {
      const { s, convs, msgs } = nuevoServicio();
      await s.limpiar();
      expect(msgs.borrados).toHaveLength(1);
      expect(convs.borrados).toHaveLength(1);
    } finally {
      delete process.env.WHATSAPP_RETENCION_DIAS;
    }
  });

  it('copia la foto del cliente a la base y la sirve desde ahí', async () => {
    const f = jest.spyOn(global, 'fetch').mockImplementation(
      async () =>
        new Response(Buffer.from('imagen'), {
          status: 200,
          headers: { 'content-type': 'image/jpeg' },
        }),
    );
    try {
      const { s, fotos, msgs } = nuevoServicio();
      await s.registrarEntrante({
        ...cliente,
        texto: '📷 Foto',
        mediaUrl: 'https://api.twilio.com/2010/foto',
        mediaTipo: 'image/jpeg',
      });
      await new Promise((r) => setTimeout(r, 20));
      expect(fotos.filas).toHaveLength(1);
      expect(fotos.filas[0].mime).toBe('image/jpeg');
      const id = msgs.filas[0].id;
      const llamadas = f.mock.calls.length;
      const img = await s.fotoDe(id);
      expect(img.mime).toBe('image/jpeg');
      expect(f.mock.calls.length).toBe(llamadas); // no volvió a pedirla a Twilio
    } finally {
      f.mockRestore();
    }
  });

  it('si la copia no se alcanzó a guardar, se baja de Twilio al verla y se guarda', async () => {
    const f = jest.spyOn(global, 'fetch').mockImplementation(
      async () =>
        new Response(Buffer.from('imagen'), {
          status: 200,
          headers: { 'content-type': 'image/png' },
        }),
    );
    try {
      const { s, fotos, msgs } = nuevoServicio();
      process.env.TWILIO_AUTH_TOKEN = 'token-de-prueba';
      s.eventos.complete();
      await msgs.save({
        conversacionId: 'x',
        autor: 'cliente',
        texto: 'foto',
        mediaUrl: 'https://api.twilio.com/2010/foto',
      });
      // La conversación del mensaje debe existir para tener la cuenta de Twilio.
      const convs = (s as any).conversaciones as RepoFalso<any>;
      const c = await convs.save({ id: 'x', accountSid: cliente.accountSid });
      expect(c.id).toBe('x');
      const img = await s.fotoDe(msgs.filas[0].id);
      expect(img.mime).toBe('image/png');
      expect(fotos.filas).toHaveLength(1);
    } finally {
      f.mockRestore();
    }
  });
});

describe('envío por Twilio', () => {
  afterEach(() => jest.restoreAllMocks());

  it('manda el mensaje con la cuenta y los números correctos', async () => {
    const f = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response('{"sid":"SM1"}', { status: 201 }));
    const sid = await enviarWhatsapp({
      accountSid: 'AC' + 'a'.repeat(32),
      token: 't',
      desde: 'whatsapp:+19787881580',
      para: 'whatsapp:+524431234567',
      texto: 'Hola & gracias',
    });
    expect(sid).toBe('SM1');
    const [url, op] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      `https://api.twilio.com/2010-04-01/Accounts/AC${'a'.repeat(32)}/Messages.json`,
    );
    const cuerpo = new URLSearchParams(op.body as string);
    expect(cuerpo.get('From')).toBe('whatsapp:+19787881580');
    expect(cuerpo.get('To')).toBe('whatsapp:+524431234567');
    expect(cuerpo.get('Body')).toBe('Hola & gracias');
  });

  it('no manda nada con cuentas o números raros', async () => {
    const f = jest.spyOn(global, 'fetch');
    const base = {
      accountSid: 'AC' + 'a'.repeat(32),
      token: 't',
      desde: 'whatsapp:+19787881580',
      para: 'whatsapp:+524431234567',
      texto: 'Hola',
    };
    await expect(
      enviarWhatsapp({ ...base, accountSid: 'xx' }),
    ).rejects.toThrow();
    await expect(enviarWhatsapp({ ...base, para: '+52443' })).rejects.toThrow();
    await expect(
      enviarWhatsapp({ ...base, para: 'whatsapp:+52443;DROP' }),
    ).rejects.toThrow();
    expect(f).not.toHaveBeenCalled();
  });

  it('un error de Twilio no deja el texto ni el número en el mensaje', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response('{"message":"x"}', { status: 401 }));
    await expect(
      enviarWhatsapp({
        accountSid: 'AC' + 'a'.repeat(32),
        token: 't',
        desde: 'whatsapp:+19787881580',
        para: 'whatsapp:+524431234567',
        texto: 'secreto',
      }),
    ).rejects.toThrow('Twilio respondió 401');
  });
});

describe('webhook con chats', () => {
  const url = 'https://aragorn-system.com/api/whatsapp/webhook';
  const armar = (modo: 'bot' | 'operador') => {
    process.env.TWILIO_AUTH_TOKEN = 'token-de-prueba';
    process.env.TWILIO_WEBHOOK_URL = url;
    process.env.WHATSAPP_ESCRIBIENDO = 'false';
    const eventos: string[] = [];
    const chats: any = {
      registrarEntrante: jest.fn(async () => ({ id: 'c1', modo })),
      botEscribiendo: jest.fn((_: string, e: boolean) =>
        eventos.push(e ? 'escribiendo' : 'listo'),
      ),
      modoDe: jest.fn(async () => modo),
      registrarBot: jest.fn(async () => undefined),
    };
    const whatsapp: any = { recibir: jest.fn(async () => 'Respuesta del bot') };
    const salidas: any = { enviar: jest.fn(async () => undefined) };
    const controlador = new WhatsappController(whatsapp, chats, salidas);
    const cuerpo = {
      From: 'whatsapp:+524431234567',
      To: 'whatsapp:+19787881580',
      Body: 'Hola',
      AccountSid: 'AC' + '1'.repeat(32),
      MessageSid: 'SM' + '2'.repeat(32),
    };
    const firma = firmaTwilio('token-de-prueba', url, cuerpo);
    return { controlador, chats, whatsapp, cuerpo, firma, eventos };
  };

  it('con el bot al mando guarda, contesta y apaga el «escribiendo…»', async () => {
    const { controlador, chats, whatsapp, cuerpo, firma, eventos } =
      armar('bot');
    const r = await controlador.webhook(cuerpo, firma);
    expect(r).toContain('Respuesta del bot');
    expect(whatsapp.recibir).toHaveBeenCalledTimes(1);
    expect(chats.registrarBot).toHaveBeenCalledWith('c1', 'Respuesta del bot');
    expect(eventos).toEqual(['escribiendo', 'listo']);
  });

  it('con un operador al mando el bot se calla', async () => {
    const { controlador, chats, whatsapp, cuerpo, firma } = armar('operador');
    const r = await controlador.webhook(cuerpo, firma);
    expect(r).toBe(
      '<?xml version="1.0" encoding="UTF-8"?><Response></Response>',
    );
    expect(whatsapp.recibir).not.toHaveBeenCalled();
    expect(chats.registrarEntrante).toHaveBeenCalledTimes(1);
  });

  it('si el operador toma el chat durante la espera, no se manda la respuesta del bot', async () => {
    const { controlador, chats, cuerpo, firma } = armar('bot');
    chats.modoDe = jest.fn(async () => 'operador');
    const r = await controlador.webhook(cuerpo, firma);
    expect(r).toContain('<Response></Response>');
    expect(chats.registrarBot).not.toHaveBeenCalled();
  });

  it('con fotos y botones contesta a Twilio de inmediato y los manda en segundo plano', async () => {
    const { controlador, chats, whatsapp, cuerpo, firma, eventos } =
      armar('bot');
    whatsapp.recibir = jest.fn(async () => [
      { tipo: 'texto', texto: 'Mira' },
      { tipo: 'foto', texto: '1', mediaUrl: 'https://x/1.jpg' },
    ]);
    let enviadas: any[] = [];
    let termino: () => void = () => undefined;
    const fin = new Promise<void>((r) => (termino = r));
    (controlador as any).salidas = {
      enviar: jest.fn(async (_d: any, s: any[]) => {
        await new Promise((r) => setTimeout(r, 30));
        enviadas = s;
        termino();
      }),
    };
    const r = await controlador.webhook(cuerpo, firma);
    expect(r).toContain('<Response></Response>');
    expect(enviadas).toHaveLength(0); // todavía no terminaba de mandarlos
    expect(eventos).toEqual(['escribiendo']); // sigue «escribiendo…» hasta que termine
    await fin;
    await new Promise((r) => setTimeout(r, 5));
    expect(enviadas).toHaveLength(2);
    expect(eventos).toEqual(['escribiendo', 'listo']);
    expect(chats.registrarBot).not.toHaveBeenCalled(); // el emisor deja constancia de cada uno
  });

  it('si no se puede guardar el chat, el bot contesta igual', async () => {
    const { controlador, chats, cuerpo, firma } = armar('bot');
    chats.registrarEntrante = jest.fn(async () => {
      throw new Error('base caída');
    });
    const r = await controlador.webhook(cuerpo, firma);
    expect(r).toContain('Respuesta del bot');
  });
});
