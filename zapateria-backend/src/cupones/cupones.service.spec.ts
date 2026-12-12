import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { existsSync, rmSync } from 'fs';
import { join } from 'path';
import { CuponesService, generarCodigo } from './cupones.service';
import { Cupon } from '../entities/cupon.entity';

const futuro = () => new Date(Date.now() + 86400000 * 30);

/** Repositorio/EntityManager en memoria, suficiente para la lógica del servicio. */
function memoria(iniciales: Partial<Cupon>[] = []) {
  const filas: Cupon[] = iniciales.map(
    (c, i) =>
      ({ id: `id${i}`, estado: 'ACTIVO', vence: futuro(), ...c }) as Cupon,
  );
  let n = filas.length;
  const guardar = (c: Cupon) => {
    if (!c.id) c.id = `id${n++}`;
    const i = filas.findIndex((f) => f.id === c.id);
    if (i >= 0) filas[i] = c;
    else filas.push(c);
    return Promise.resolve(c);
  };
  const repo = {
    create: (d: Partial<Cupon>) => ({ ...d }) as Cupon,
    save: guardar,
    exists: ({ where }: { where: { codigo: string } }) =>
      Promise.resolve(filas.some((f) => f.codigo === where.codigo)),
    findOne: ({ where }: { where: { codigo: string } }) =>
      Promise.resolve(filas.find((f) => f.codigo === where.codigo) ?? null),
    update: jest.fn(),
  };
  const em = {
    getRepository: () => repo,
    findOne: (_e: unknown, o: { where: { codigo: string }; lock?: unknown }) =>
      repo.findOne(o),
    save: guardar,
  };
  return {
    filas,
    repo,
    em: em as never,
    svc: new CuponesService(repo as never),
  };
}

describe('CuponesService', () => {
  it('genera códigos CUP- + 12 caracteres sin ambiguos', () => {
    for (let i = 0; i < 200; i++) {
      expect(generarCodigo()).toMatch(/^CUP-[2-9A-HJKMN-Z]{12}$/);
    }
  });

  it('emite un cupón activo con código único y vigencia de 6 meses', async () => {
    const { svc, filas } = memoria();
    const a = await svc.emitir({
      clienteNombre: 'Ana',
      clienteTelefono: '4431112233',
      monto: 150,
    });
    const b = await svc.emitir({
      clienteNombre: 'Ana',
      clienteTelefono: '4431112233',
      monto: 50.5,
    });
    expect(a.codigo).not.toBe(b.codigo);
    expect(a).toMatchObject({
      estado: 'ACTIVO',
      saldo: 150,
      montoInicial: 150,
      notificadoEn: null,
    });
    expect(a.vence.getTime()).toBeGreaterThan(Date.now() + 86400000 * 170);
    expect(filas).toHaveLength(2);
  });

  it('reintenta si el código ya existe', async () => {
    const { svc, repo } = memoria();
    const spy = jest.spyOn(repo, 'exists').mockResolvedValueOnce(true);
    const c = await svc.emitir({
      clienteNombre: 'Ana',
      clienteTelefono: '4431112233',
      monto: 10,
    });
    expect(c.codigo).toMatch(/^CUP-/);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('canje total deja el cupón USADO sin restante', async () => {
    const { svc, em, filas } = memoria([
      {
        codigo: 'CUP-AAAAAAAAAAAA',
        saldo: 100,
        montoInicial: 100,
        clienteNombre: 'Ana',
        clienteTelefono: '4431112233',
      },
    ]);
    const r = await svc.canjear(em, 'CUP-AAAAAAAAAAAA', 100);
    expect(r.usado.estado).toBe('USADO');
    expect(r.restante).toBeNull();
    expect(filas).toHaveLength(1);
  });

  it('canje parcial marca REEMPLAZADO y emite el restante con la misma vigencia', async () => {
    const vence = futuro();
    const { svc, em } = memoria([
      {
        codigo: 'CUP-AAAAAAAAAAAA',
        saldo: 100,
        montoInicial: 100,
        vence,
        clienteNombre: 'Ana',
        clienteTelefono: '4431112233',
        id: 'orig',
      },
    ]);
    const r = await svc.canjear(em, 'cup-aaaaaaaaaaaa', 30.1);
    expect(r.usado.estado).toBe('REEMPLAZADO');
    expect(r.restante).toMatchObject({
      saldo: 69.9,
      estado: 'ACTIVO',
      cuponOrigenId: 'orig',
      clienteTelefono: '4431112233',
    });
    expect(r.restante!.vence).toEqual(vence);
    expect(r.restante!.codigo).not.toBe('CUP-AAAAAAAAAAAA');
  });

  it('rechaza cupón inexistente, usado, vencido y monto mayor al saldo', async () => {
    const { svc, em } = memoria([
      { codigo: 'CUP-USADO', saldo: 0, estado: 'USADO' },
      { codigo: 'CUP-VENCIDO', saldo: 50, vence: new Date(Date.now() - 1000) },
      { codigo: 'CUP-POCO', saldo: 50 },
    ]);
    await expect(svc.canjear(em, 'CUP-NADA', 10)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(svc.canjear(em, 'CUP-USADO', 10)).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(svc.canjear(em, 'CUP-VENCIDO', 10)).rejects.toThrow('venció');
    await expect(svc.canjear(em, 'CUP-POCO', 50.01)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(svc.canjear(em, 'CUP-POCO', 0)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('buscarPorCodigo: 404 y marca VENCIDO si ya pasó', async () => {
    const { svc, repo } = memoria([
      { codigo: 'CUP-VIEJO', saldo: 5, vence: new Date(Date.now() - 1000) },
    ]);
    await expect(svc.buscarPorCodigo('CUP-NO')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect((await svc.buscarPorCodigo('CUP-VIEJO')).estado).toBe('VENCIDO');
    expect(repo.update).toHaveBeenCalled();
  });

  it('generarQr escribe el PNG una vez y devuelve la URL pública', async () => {
    const { svc } = memoria();
    const codigo = 'CUP-PRUEBAQR0001';
    const png = join(process.cwd(), 'uploads', 'cupones', `${codigo}.png`);
    rmSync(png, { force: true });
    process.env.PUBLIC_URL = 'https://ejemplo.test/';
    const url = await svc.generarQr({ codigo } as Cupon);
    expect(url).toBe(`https://ejemplo.test/uploads/cupones/${codigo}.png`);
    expect(existsSync(png)).toBe(true);
    rmSync(png, { force: true });
    delete process.env.PUBLIC_URL;
  });
});

describe('CuponesService.listar', () => {
  /** Repos falsos: el servicio solo les pide find/findAndCount y el resumen por estado. */
  function armar(opciones: {
    cupones: Partial<Cupon>[];
    ventas?: unknown[];
    apartados?: unknown[];
    hijos?: Partial<Cupon>[];
  }) {
    const findAndCount = jest
      .fn()
      .mockResolvedValue([opciones.cupones, opciones.cupones.length]);
    const repo = {
      findAndCount,
      find: jest.fn().mockResolvedValue(opciones.hijos ?? []),
      update: jest.fn().mockResolvedValue({ affected: 0 }),
      createQueryBuilder: () => {
        const qb = {
          select: () => qb,
          addSelect: () => qb,
          groupBy: () => qb,
          getRawMany: () =>
            Promise.resolve([
              { estado: 'ACTIVO', n: '2', saldo: '300.00' },
              { estado: 'USADO', n: '1', saldo: '0' },
            ]),
        };
        return qb;
      },
    };
    const datos = {
      getRepository: (e: { name: string }) => ({
        find: jest
          .fn()
          .mockResolvedValue(
            e.name === 'Venta'
              ? (opciones.ventas ?? [])
              : (opciones.apartados ?? []),
          ),
      }),
    };
    return {
      findAndCount,
      svc: new CuponesService(repo as never, datos as never),
    };
  }

  it('«CANJEADO» busca USADO y REEMPLAZADO, y el texto busca por código, nombre y teléfono', async () => {
    const { svc, findAndCount } = armar({ cupones: [] });
    await svc.listar({ estado: 'canjeado', q: 'maría 443' });
    const llamada = findAndCount.mock.calls[0] as [
      { where: { estado: unknown }[] },
    ];
    const { where } = llamada[0];
    expect(where).toHaveLength(3); // código, nombre y teléfono («443» son 3 dígitos)
    expect(JSON.stringify(where[0].estado)).toContain('USADO');
    expect(JSON.stringify(where[0].estado)).toContain('REEMPLAZADO');
  });

  it('muestra en qué venta se canjeó, el apartado de origen y el cupón que lo reemplazó', async () => {
    const { svc } = armar({
      cupones: [
        {
          id: 'c1',
          codigo: 'CUP-AAA',
          clienteNombre: 'María López',
          clienteTelefono: '4431234567',
          montoInicial: 170,
          saldo: 0,
          estado: 'REEMPLAZADO',
          apartadoId: 'ap1',
          vence: new Date('2027-06-01T00:00:00Z'),
          createdAt: new Date('2026-12-01T00:00:00Z'),
          notificadoEn: null,
        },
      ],
      ventas: [
        {
          cuponCodigo: 'CUP-AAA',
          folio: 'V-1',
          fecha: new Date('2026-12-20T18:00:00Z'),
          montoCupon: '50.00',
        },
      ],
      apartados: [{ id: 'ap1', folio: 'AP-7' }],
      hijos: [{ cuponOrigenId: 'c1', codigo: 'CUP-BBB' }],
    });
    const r = await svc.listar({});
    expect(r.data[0]).toMatchObject({
      apartadoFolio: 'AP-7',
      reemplazadoPor: 'CUP-BBB',
      canjes: [{ ventaFolio: 'V-1', monto: 50 }],
    });
    expect(r.resumen).toEqual({ ACTIVO: 2, USADO: 1 });
    expect(r.saldoActivo).toBe(300);
  });

  it('limita la página a 50 y nunca baja de la 1', async () => {
    const { svc, findAndCount } = armar({ cupones: [] });
    await svc.listar({ page: -3, limit: 999 });
    const llamada = findAndCount.mock.calls[0] as [object];
    expect(llamada[0]).toMatchObject({ skip: 0, take: 50 });
  });
});
