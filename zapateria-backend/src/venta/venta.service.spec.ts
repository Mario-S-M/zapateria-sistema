import { BadRequestException, ConflictException } from '@nestjs/common';
import { VentaService } from './venta.service';

jest.mock('../inventario/stock.helper', () => ({
  reservarStock: jest.fn().mockResolvedValue(undefined),
}));

const dto = (extra: object = {}) =>
  ({
    folio: 'F1',
    tipoPrecio: 'PUBLICO',
    items: [{ zapatoId: 'z1', cantidad: 2, precioUnitario: 100 }],
    ...extra,
  }) as never;

function armar(canjear: jest.Mock) {
  const guardados: unknown[] = [];
  const em = {
    create: (_e: unknown, d: object) => ({ id: 'v1', ...d }),
    save: jest.fn((x: unknown) => {
      guardados.push(x);
      return Promise.resolve(x);
    }),
  };
  const dataSource = {
    transaction: jest.fn((fn: (e: unknown) => Promise<string>) => fn(em)),
  };
  const notificador = { enviarCupon: jest.fn().mockResolvedValue(true) };
  const svc = new VentaService(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    dataSource as never,
    { canjear } as never,
    notificador as never,
  );
  jest.spyOn(svc, 'findOne').mockResolvedValue({ id: 'v1' } as never);
  return { svc, em, notificador, guardados };
}

describe('VentaService.create con cupón', () => {
  it('sin cupón no canjea nada y guarda montoCupon 0', async () => {
    const canjear = jest.fn();
    const { svc, em } = armar(canjear);
    await svc.create(dto());
    expect(canjear).not.toHaveBeenCalled();
    expect(em.save).toHaveBeenCalledWith(
      expect.objectContaining({ montoCupon: 0, cuponCodigo: null, total: 200 }),
    );
  });

  it('canjea dentro de la transacción y guarda monto y código; avisa el restante', async () => {
    const restante = { codigo: 'CUP-NUEVO' };
    const canjear = jest.fn().mockResolvedValue({ usado: {}, restante });
    const { svc, em, notificador } = armar(canjear);
    await svc.create(dto({ cupon: { codigo: 'cup-abc', monto: 80 } }));
    expect(canjear).toHaveBeenCalledWith(em, 'cup-abc', 80);
    expect(em.save).toHaveBeenCalledWith(
      expect.objectContaining({
        montoCupon: 80,
        cuponCodigo: 'CUP-ABC',
        total: 200,
      }),
    );
    await new Promise((r) => setImmediate(r));
    expect(notificador.enviarCupon).toHaveBeenCalledWith(
      restante,
      'saldo_restante',
    );
  });

  it('si avisar falla, la venta no se cae', async () => {
    const canjear = jest
      .fn()
      .mockResolvedValue({ usado: {}, restante: { codigo: 'X' } });
    const { svc, notificador } = armar(canjear);
    notificador.enviarCupon.mockRejectedValue(new Error('twilio'));
    await expect(
      svc.create(dto({ cupon: { codigo: 'C', monto: 10 } })),
    ).resolves.toBeTruthy();
    await new Promise((r) => setImmediate(r));
  });

  it('monto mayor al total: 400 y no toca el cupón', async () => {
    const canjear = jest.fn();
    const { svc } = armar(canjear);
    await expect(
      svc.create(dto({ cupon: { codigo: 'C', monto: 201 } })),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(canjear).not.toHaveBeenCalled();
  });

  it('si el canje falla, no se guarda la venta ni se avisa', async () => {
    const canjear = jest
      .fn()
      .mockRejectedValue(new ConflictException('Este cupón ya fue usado'));
    const { svc, em, notificador } = armar(canjear);
    await expect(
      svc.create(dto({ cupon: { codigo: 'C', monto: 10 } })),
    ).rejects.toThrow('ya fue usado');
    expect(em.save).not.toHaveBeenCalled();
    expect(notificador.enviarCupon).not.toHaveBeenCalled();
  });
});
