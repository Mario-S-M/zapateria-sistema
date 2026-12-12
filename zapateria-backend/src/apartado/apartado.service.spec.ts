import { BadRequestException } from '@nestjs/common';
import { ApartadoService } from './apartado.service';
import { Apartado, EstadoApartado } from '../entities/apartado.entity';
import { Abono, MetodoAbono } from '../entities/abono.entity';
import { CreateApartadoDto } from '../dto/apartado.dto';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';

jest.mock('../inventario/stock.helper', () => ({
  reservarStock: jest.fn().mockResolvedValue(undefined),
}));

const VENCE = new Date('2027-01-12T19:06:00Z');

function armar(opciones: {
  total: number;
  abonado: number;
  extendido?: boolean;
  cupones?: { emitir: jest.Mock };
}) {
  const apartado = {
    id: 'a1',
    estado: EstadoApartado.ACTIVO,
    total: opciones.total,
    vence: VENCE,
    extendido: opciones.extendido ?? false,
    clienteNombre: 'María López',
    clienteTelefono: '4431234567',
  } as unknown as Apartado;
  const abonos = [{ monto: opciones.abonado }] as Abono[];
  const guardados: unknown[] = [];
  const actualizaciones: Record<string, unknown>[] = [];
  const em = {
    findOne: jest.fn().mockResolvedValue(apartado),
    find: jest.fn().mockResolvedValue(abonos),
    create: jest.fn((_e: unknown, d: unknown) => d),
    save: jest.fn((x: unknown) => {
      guardados.push(x);
      return Promise.resolve(x);
    }),
    update: jest.fn(
      (_e: unknown, _id: string, cambios: Record<string, unknown>) => {
        actualizaciones.push(cambios);
        return Promise.resolve();
      },
    ),
  };
  const dataSource = {
    transaction: jest.fn((cb: (m: typeof em) => Promise<unknown>) => cb(em)),
  };
  const repo = { findOne: jest.fn().mockResolvedValue(apartado) };
  const service = new ApartadoService(
    repo as never,
    dataSource as never,
    opciones.cupones as never,
  );
  return { service, em, actualizaciones, guardados };
}

const abono = (monto: number) => ({ monto, metodoPago: MetodoAbono.EFECTIVO });

describe('ApartadoService.addAbono', () => {
  it('un abono >= 50% del saldo extiende 7 días sobre el vencimiento original', async () => {
    const { service, actualizaciones } = armar({ total: 290, abonado: 50 });
    await service.addAbono('a1', abono(120));
    expect(actualizaciones).toHaveLength(1);
    expect((actualizaciones[0].vence as Date).toISOString()).toBe(
      '2027-01-19T19:06:00.000Z',
    );
    expect(actualizaciones[0].extendido).toBe(true);
    expect(actualizaciones[0].recordatorios).toEqual({ d7: 'omitido' });
  });

  it('un abono pequeño no extiende', async () => {
    const { service, actualizaciones } = armar({ total: 290, abonado: 50 });
    await service.addAbono('a1', abono(119.99));
    expect(actualizaciones).toHaveLength(0);
  });

  it('solo extiende una vez: el segundo abono grande no vuelve a extender', async () => {
    const { service, actualizaciones } = armar({
      total: 290,
      abonado: 50,
      extendido: true,
    });
    await service.addAbono('a1', abono(200));
    expect(actualizaciones).toHaveLength(0);
  });

  it('un abono que liquida también extiende la primera vez', async () => {
    const { service, actualizaciones } = armar({ total: 290, abonado: 50 });
    await service.addAbono('a1', abono(240));
    expect(actualizaciones[0].extendido).toBe(true);
  });

  it('rechaza un abono mayor al saldo', async () => {
    const { service } = armar({ total: 290, abonado: 50 });
    await expect(service.addAbono('a1', abono(240.01))).rejects.toThrow(
      BadRequestException,
    );
  });
});

describe('ApartadoService.create', () => {
  const dto = (extra: Partial<CreateApartadoDto> = {}) =>
    ({
      folio: 'AP-1',
      clienteNombre: 'Ana',
      clienteTelefono: '4431234567',
      tipoPrecio: 'publico',
      items: [{ zapatoId: 'z', cantidad: 1, precioUnitario: 290 }],
      abonoInicial: abono(50),
      ...extra,
    }) as unknown as CreateApartadoDto;

  it('rechaza sin abono inicial', async () => {
    const { service } = armar({ total: 290, abonado: 0 });
    await expect(
      service.create(dto({ abonoInicial: undefined })),
    ).rejects.toThrow('El abono inicial es obligatorio');
  });

  it('rechaza abono inicial mayor al total', async () => {
    const { service } = armar({ total: 290, abonado: 0 });
    await expect(
      service.create(dto({ abonoInicial: abono(300) })),
    ).rejects.toThrow('El abono no puede ser mayor al total');
  });

  it('crea con vence a un mes y guarda el abono inicial', async () => {
    const { service, em } = armar({ total: 290, abonado: 0 });
    em.save.mockImplementation((x: unknown) =>
      Promise.resolve(Array.isArray(x) ? x : { id: 'a1', ...(x as object) }),
    );
    await service.create(dto());
    const creado = em.create.mock.calls.find(([e]) => e === Apartado)![1] as {
      vence: Date;
    };
    expect(creado.vence.getTime()).toBeGreaterThan(Date.now());
    expect(em.create.mock.calls.some(([e]) => e === Abono)).toBe(true);
  });
});

describe('CreateApartadoDto', () => {
  it('exige abonoInicial con mensaje en español', async () => {
    const o = plainToInstance(CreateApartadoDto, {
      folio: 'AP-1',
      clienteNombre: 'Ana',
      clienteTelefono: '4431234567',
      tipoPrecio: 'publico',
      items: [{ zapatoId: 'z', cantidad: 1, precioUnitario: 290 }],
    });
    const errores = await validate(o);
    const e = errores.find((x) => x.property === 'abonoInicial');
    expect(Object.values(e?.constraints ?? {})).toContain(
      'El abono inicial es obligatorio',
    );
  });
});

describe('ApartadoService.cancelarPorVencimiento', () => {
  it('cancela y emite el cupón por el 100% abonado dentro de la misma transacción', async () => {
    const cupones = {
      emitir: jest.fn().mockResolvedValue({ id: 'c1', codigo: 'CUP-X' }),
    };
    const { service, em, actualizaciones } = armar({
      total: 290,
      abonado: 120,
      cupones,
    });
    const r = await service.cancelarPorVencimiento('a1');
    expect(actualizaciones[0]).toEqual({ estado: EstadoApartado.CANCELADO });
    expect(cupones.emitir).toHaveBeenCalledWith(
      {
        clienteNombre: 'María López',
        clienteTelefono: '4431234567',
        monto: 120,
        apartadoId: 'a1',
      },
      em, // misma transacción: si falla el cupón, no se cancela nada
    );
    expect(r.cupon).toEqual({ id: 'c1', codigo: 'CUP-X' });
  });

  it('sin abonos cancela y no emite cupón', async () => {
    const cupones = { emitir: jest.fn() };
    const { service } = armar({ total: 290, abonado: 0, cupones });
    const r = await service.cancelarPorVencimiento('a1');
    expect(cupones.emitir).not.toHaveBeenCalled();
    expect(r.cupon).toBeNull();
  });

  it('si no se puede emitir el cupón, falla toda la transacción', async () => {
    const cupones = {
      emitir: jest.fn().mockRejectedValue(new Error('sin código único')),
    };
    const { service } = armar({ total: 290, abonado: 120, cupones });
    await expect(service.cancelarPorVencimiento('a1')).rejects.toThrow(
      'sin código único',
    );
  });
});
