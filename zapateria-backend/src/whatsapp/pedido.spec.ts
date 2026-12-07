/* eslint-disable @typescript-eslint/require-await, @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call */
import { ConflictException } from '@nestjs/common';
import { FilaCatalogo } from './catalogo';
import { CatalogoService } from './catalogo.service';
import {
  avanzar,
  BOTON,
  Borrador,
  iniciar,
  limpiarTexto,
  pideCancelar,
  zonaDeCp,
} from './pedido.flow';
import { WhatsappService } from './whatsapp.service';

const ITEM = {
  zapatoId: 'z1',
  colorId: 'c1',
  nombre: 'Karemboo 090',
  color: 'Negro/Gris',
  talla: 18,
  precio: 378,
};

describe('pasos del pedido', () => {
  it('empieza preguntando recoger o domicilio con dos botones', () => {
    const r = iniciar(ITEM);
    expect(r.borrador.fase).toBe('entrega');
    expect(r.mensaje.botones?.map((b) => b.id)).toEqual([
      BOTON.tienda,
      BOTON.domicilio,
    ]);
  });

  it('recoger en tienda: nombre y listo para confirmar, sin pedir dirección', () => {
    let r = avanzar(iniciar(ITEM).borrador, '', BOTON.tienda);
    expect(r.borrador.fase).toBe('nombre');
    r = avanzar(r.borrador, 'María López');
    expect(r.borrador.fase).toBe('confirmar');
    expect(r.mensaje.texto).toContain('recoger en tienda');
    expect(r.mensaje.texto).toContain('María López');
    expect(r.mensaje.texto).not.toMatch(/Dirección/);
    expect(r.mensaje.botones?.map((b) => b.id)).toEqual([
      BOTON.confirmar,
      BOTON.cancelar,
    ]);
    expect(avanzar(r.borrador, '', BOTON.confirmar).accion).toBe('crear');
    expect(avanzar(r.borrador, 'sí').accion).toBe('crear');
  });

  it('domicilio en Morelia: pide calle, colonia y código postal y lo marca local', () => {
    let r = avanzar(iniciar(ITEM).borrador, 'a domicilio');
    r = avanzar(r.borrador, 'Ana');
    expect(r.borrador.fase).toBe('calle');
    r = avanzar(r.borrador, 'Av. Madero 123');
    r = avanzar(r.borrador, 'Centro');
    expect(r.borrador.fase).toBe('cp');
    r = avanzar(r.borrador, 'CP 58000');
    expect(r.borrador.fase).toBe('confirmar');
    expect(r.borrador.zona).toBe('local');
    expect(r.mensaje.texto).toContain('Morelia');
    expect(r.mensaje.texto).toContain('Av. Madero 123, Centro, C.P. 58000');
  });

  it('domicilio fuera de Morelia se marca nacional', () => {
    expect(zonaDeCp('64000')).toBe('nacional');
    expect(zonaDeCp('58100')).toBe('local');
    expect(zonaDeCp('58100', '60000-60100')).toBe('nacional');
  });

  it('no avanza con datos inválidos y vuelve a preguntar', () => {
    const b: Borrador = { ...iniciar(ITEM).borrador, entrega: 'domicilio' };
    expect(avanzar({ ...b, fase: 'nombre' }, '12').borrador.fase).toBe(
      'nombre',
    );
    expect(avanzar({ ...b, fase: 'calle' }, 'x').borrador.fase).toBe('calle');
    expect(avanzar({ ...b, fase: 'cp' }, '580').borrador.fase).toBe('cp');
    expect(avanzar({ ...b, fase: 'entrega' }, 'no sé').borrador.fase).toBe(
      'entrega',
    );
  });

  it('se puede cancelar en cualquier paso', () => {
    const b = { ...iniciar(ITEM).borrador, fase: 'calle' as const };
    expect(avanzar(b, 'cancelar').accion).toBe('cancelar');
    expect(avanzar(b, '', BOTON.cancelar).accion).toBe('cancelar');
    expect(pideCancelar('Mejor no')).toBe(true);
    expect(pideCancelar('Calle Cancelación 5')).toBe(false);
  });

  it('limpia el texto de caracteres raros y largos', () => {
    expect(limpiarTexto('  Av.\u0000 Madero\n 5 ', 30)).toBe('Av. Madero 5');
    expect(limpiarTexto('x'.repeat(200), 100)).toBeNull();
    expect(limpiarTexto('   ', 10)).toBeNull();
  });
});

const ID = '11111111-1111-1111-1111-111111111111';
const FILAS: FilaCatalogo[] = [
  {
    zapatoId: ID,
    nombre: 'Karemboo',
    modelo: '090',
    categoria: 'Botas',
    foto: null,
    precioBase: 378,
    rangos: [],
    color: 'Negro/Gris',
    talla: 18,
    cantidad: 2,
    caracteristicas: ['unisex'],
  },
];

describe('pedido completo en el chat', () => {
  const armar = (crear?: (d: any) => Promise<any>) => {
    const creados: any[] = [];
    const zapatos = [
      {
        id: ID,
        nombre: 'Karemboo',
        modelo: '090',
        precioPublico: 378,
        precioRangos: [],
      },
    ];
    // Otro modelo que lleva el número en el nombre: «18» no debe confundirse con él.
    const conOtro = [
      ...zapatos,
      {
        id: '22222222-2222-2222-2222-222222222222',
        nombre: 'zapatilla dobdies',
        modelo: '18-21 330',
        precioPublico: 265,
        precioRangos: [],
      },
    ];
    const repoZapatos: any = {
      find: async () => conOtro,
      findOne: async ({ where }: any) =>
        zapatos.find((z) => z.id === where.id) ?? null,
    };
    const repoInv: any = {
      find: async () =>
        FILAS.map((f) => ({
          talla: f.talla,
          cantidad: f.cantidad,
          colorId: 'c1',
          color: { nombre: f.color },
        })),
    };
    const catalogo: any = {
      filas: async () => FILAS,
      colores: async () => ['Negro', 'Gris'],
      urlFoto: (r: string) => r,
    };
    const pedidos: any = {
      crear:
        crear ??
        (async (d: any) => {
          creados.push(d);
          return { folio: 'PED-TEST01', ...d };
        }),
    };
    process.env.WHATSAPP_ESPERA_MS = '0';
    const s = new WhatsappService(
      repoZapatos,
      repoInv,
      catalogo as CatalogoService,
      pedidos,
    );
    s.ia = null;
    return { s, creados };
  };
  const tel = 'whatsapp:+524431112233';
  const textoDe = (r: unknown) =>
    typeof r === 'string' ? r : (r as any[]).map((x) => x.texto).join('\n');
  const ids = (r: unknown) =>
    (r as any[]).flatMap((x) => (x.botones ?? []).map((b: any) => b.id));

  /** Deja al cliente en «sí hay talla 18 en Negro/Gris» con el botón de pedir. */
  const hastaPedir = async (s: WhatsappService) => {
    await s.recibir('karemboo 090', tel);
    await s.recibir('negro', tel);
    return s.recibir('18', tel);
  };

  it('contestar «18» sigue con el modelo que se veía, no con otro que lleva 18 en el nombre', async () => {
    const { s } = armar();
    const r = await hastaPedir(s);
    expect(textoDe(r)).toContain('Karemboo');
    expect(textoDe(r)).not.toContain('dobdies');
  });

  it('al confirmar la talla ofrece «Quiero pedirlo»', async () => {
    const { s } = armar();
    const r = await hastaPedir(s);
    expect(textoDe(r)).toContain('Sí tenemos talla 18');
    expect(ids(r)).toContain(BOTON.iniciar);
  });

  it('recoger en tienda: crea el pedido apartando el par y avisa el folio', async () => {
    const { s, creados } = armar();
    await hastaPedir(s);
    const q = await s.recibirBoton(BOTON.iniciar, 'Quiero pedirlo', tel);
    expect(ids(q)).toEqual([BOTON.tienda, BOTON.domicilio]);
    const n = await s.recibirBoton(BOTON.tienda, 'Recoger en tienda', tel);
    expect(textoDe(n)).toMatch(/a nombre de quién/i);
    const res = await s.recibir('María López', tel);
    expect(textoDe(res)).toContain('Resumen de tu pedido');
    expect(ids(res)).toEqual([BOTON.confirmar, BOTON.cancelar]);
    const fin = await s.recibirBoton(BOTON.confirmar, 'Confirmar', tel);
    expect(textoDe(fin)).toContain('PED-TEST01');
    expect(textoDe(fin)).toContain('recojas en tienda');
    expect(creados).toHaveLength(1);
    expect(creados[0]).toMatchObject({
      clienteNombre: 'María López',
      clienteTelefono: '+524431112233',
      tipoEntrega: 'TIENDA',
      items: [
        {
          zapatoId: ID,
          colorId: 'c1',
          talla: 18,
          cantidad: 1,
          precioUnitario: 378,
        },
      ],
    });
  });

  it('a domicilio guarda la dirección y la zona', async () => {
    const { s, creados } = armar();
    await hastaPedir(s);
    await s.recibirBoton(BOTON.iniciar, 'Quiero pedirlo', tel);
    await s.recibirBoton(BOTON.domicilio, 'A domicilio', tel);
    await s.recibir('Ana Ruiz', tel);
    await s.recibir('Av. Madero 123', tel);
    await s.recibir('Centro', tel);
    await s.recibir('58000', tel);
    const fin = await s.recibirBoton(BOTON.confirmar, 'Confirmar', tel);
    expect(textoDe(fin)).toContain('costo del envío');
    expect(creados[0]).toMatchObject({
      tipoEntrega: 'DOMICILIO',
      zona: 'LOCAL',
      calle: 'Av. Madero 123',
      colonia: 'Centro',
      codigoPostal: '58000',
    });
  });

  it('cancelar a medias no crea nada y se puede empezar otra vez', async () => {
    const { s, creados } = armar();
    await hastaPedir(s);
    await s.recibirBoton(BOTON.iniciar, 'Quiero pedirlo', tel);
    await s.recibirBoton(BOTON.tienda, 'Recoger en tienda', tel);
    const c = await s.recibir('cancelar', tel);
    expect(textoDe(c)).toContain('Sin problema');
    expect(creados).toHaveLength(0);
    const otra = await s.recibirBoton(BOTON.confirmar, 'Confirmar', tel);
    expect(textoDe(otra)).toContain('ya no está activo');
  });

  it('si se agotó justo ese par, lo dice con amabilidad y no crea el pedido', async () => {
    const { s } = armar(async () => {
      throw new ConflictException({ faltantes: [] });
    });
    await hastaPedir(s);
    await s.recibirBoton(BOTON.iniciar, 'Quiero pedirlo', tel);
    await s.recibirBoton(BOTON.tienda, 'Recoger en tienda', tel);
    await s.recibir('Luis Pérez', tel);
    const fin = await s.recibirBoton(BOTON.confirmar, 'Confirmar', tel);
    expect(textoDe(fin)).toContain('se acaba de agotar');
  });

  it('pedir sin haber elegido calzado pide primero elegirlo', async () => {
    const { s } = armar();
    const r = await s.recibirBoton(BOTON.iniciar, 'Quiero pedirlo', tel);
    expect(textoDe(r)).toContain('qué calzado, color y número');
  });
});
