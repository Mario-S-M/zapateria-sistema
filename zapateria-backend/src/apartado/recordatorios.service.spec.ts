import { Apartado, EstadoApartado } from '../entities/apartado.entity';
import {
  RecordatoriosService,
  listaDeAbonos,
  variablesAviso,
} from './recordatorios.service';

jest.mock('../whatsapp/enviar', () => ({ enviarContenido: jest.fn() }));
jest.mock('../whatsapp/credenciales', () => ({
  credencialesWa: jest.fn(() =>
    Promise.resolve({
      accountSid: 'AC' + 'a'.repeat(32),
      token: 't',
      desde: 'whatsapp:+14155550000',
    }),
  ),
}));

import { enviarContenido } from '../whatsapp/enviar';

const enviar = enviarContenido as jest.Mock;

// 12 dic 2026, 13:06 en Morelia (UTC-6) = 19:06 UTC
const abono = (monto: number, iso: string) => ({ monto, fecha: new Date(iso) });

function apartado(extra: Partial<Apartado> = {}): Apartado {
  return {
    id: 'a1',
    folio: 'AP-1',
    clienteNombre: 'María López',
    clienteTelefono: '4431234567',
    total: 290,
    estado: EstadoApartado.ACTIVO,
    extendido: false,
    recordatorios: {},
    vence: new Date('2027-01-12T18:00:00Z'),
    abonos: [abono(50, '2026-12-12T19:06:00Z')],
    ...extra,
  } as unknown as Apartado;
}

function crear(activos: Apartado[]) {
  const repo = {
    find: jest.fn().mockResolvedValue(activos),
    update: jest.fn().mockResolvedValue(undefined),
    findOne: jest.fn(),
    query: jest.fn(),
  };
  const apartadoService = {
    cancelarPorVencimiento: jest.fn().mockResolvedValue({
      apartado: {},
      cupon: { id: 'c1', codigo: 'CUP-X', createdAt: new Date() },
    }),
  };
  const cupones = {
    emitir: jest
      .fn()
      .mockResolvedValue({ id: 'c1', codigo: 'CUP-X', createdAt: new Date() }),
    pendientesDeAviso: jest.fn().mockResolvedValue([]),
  };
  const notificador = { enviarCupon: jest.fn().mockResolvedValue(true) };
  const s = new RecordatoriosService(
    repo as never,
    {} as never,
    apartadoService as never,
    cupones as never,
    notificador as never,
  );
  // Plantillas aprobadas, sin red.
  (s as unknown as { plantillas: object }).plantillas = {
    sidAprobada: jest.fn(() => Promise.resolve(`HX${'b'.repeat(32)}`)),
  };
  return { s, repo, apartadoService, cupones, notificador };
}

// 4 ene 2027, 12:00 Morelia (18:00 UTC): dentro de ventana
const DENTRO = new Date('2027-01-05T18:00:00Z');

describe('variables del aviso', () => {
  it('lista de abonos en una sola línea con fecha y hora local', () => {
    const l = listaDeAbonos([
      abono(100, '2026-12-20T16:00:00Z'),
      abono(50, '2026-12-12T19:06:00Z'),
    ]);
    expect(l).toBe('1) 12/12/26 13:06 $50.00 · 2) 20/12/26 10:00 $100.00');
    expect(l).not.toMatch(/[\n\r\t]/);
  });

  it('arma nombre, folio, vencimiento, abonado, saldo y monto para extender', () => {
    const v = variablesAviso(apartado());
    expect(v['1']).toBe('María');
    expect(v['2']).toBe('AP-1');
    expect(v['3']).toBe('12 de enero de 2027');
    expect(v['4']).toBe('50.00');
    expect(v['5']).toBe('1) 12/12/26 13:06 $50.00');
    expect(v['6']).toBe('240.00');
    expect(v['7']).toContain('$120.00');
    for (const x of Object.values(v)) expect(x).not.toMatch(/[\n\r\t]/);
  });

  it('si ya extendió, dice que no puede extenderse', () => {
    const v = variablesAviso(apartado({ extendido: true }));
    expect(v['7']).toContain('ya no puede extenderse');
    expect(v['7']).not.toContain('$');
  });
});

describe('RecordatoriosService.revisar', () => {
  const prev = process.env.RECORDATORIOS_APARTADO;
  beforeEach(() => {
    process.env.RECORDATORIOS_APARTADO = 'true';
    enviar.mockReset().mockResolvedValue('SM1');
  });
  afterAll(() => {
    process.env.RECORDATORIOS_APARTADO = prev;
  });

  it('apagado por el interruptor: no hace nada', async () => {
    process.env.RECORDATORIOS_APARTADO = 'false';
    const { s, repo } = crear([apartado()]);
    expect(await s.revisar(DENTRO)).toBe(0);
    expect(repo.find).not.toHaveBeenCalled();
  });

  it('manda d7 una semana antes y lo marca', async () => {
    const { s, repo } = crear([apartado()]);
    expect(await s.revisar(DENTRO)).toBe(1);
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(repo.update).toHaveBeenCalledWith('a1', {
      recordatorios: {
        d7: expect.stringMatching(/^2027-/) as unknown as string,
      },
    });
  });

  it('extendido no recibe d7', async () => {
    const { s } = crear([apartado({ extendido: true })]);
    expect(await s.revisar(DENTRO)).toBe(0);
    expect(enviar).not.toHaveBeenCalled();
  });

  it('manda «hoy» el día del vencimiento', async () => {
    const { s } = crear([apartado()]);
    expect(await s.revisar(new Date('2027-01-12T18:00:00Z'))).toBe(1);
  });

  it('si el envío falla no marca nada y no detiene a los demás', async () => {
    enviar
      .mockRejectedValueOnce(new Error('Twilio 500'))
      .mockResolvedValue('SM2');
    const { s, repo } = crear([
      apartado(),
      apartado({ id: 'a2', folio: 'AP-2' }),
    ]);
    expect(await s.revisar(DENTRO)).toBe(1);
    expect(repo.update).toHaveBeenCalledTimes(1);
    expect(repo.update).toHaveBeenCalledWith('a2', expect.anything());
  });

  it('cancela el vencido en una sola transacción (stock + cupón) y avisa el cupón', async () => {
    const { s, apartadoService, notificador } = crear([
      apartado({
        abonos: [
          abono(50, '2026-12-12T19:06:00Z'),
          abono(70, '2026-12-20T19:00:00Z'),
        ] as never,
      }),
    ]);
    const ahora = new Date('2027-01-13T18:00:00Z'); // día siguiente al vencimiento, 12:00 local
    expect(await s.revisar(ahora)).toBe(1);
    expect(apartadoService.cancelarPorVencimiento).toHaveBeenCalledWith('a1');
    expect(notificador.enviarCupon).toHaveBeenCalledWith(
      expect.anything(),
      'apartado_vencido',
    );
  });

  it('sin abonos no hay cupón que avisar', async () => {
    const { s, apartadoService, notificador } = crear([
      apartado({ abonos: [] }),
    ]);
    apartadoService.cancelarPorVencimiento.mockResolvedValueOnce({
      apartado: {},
      cupon: null,
    });
    await s.revisar(new Date('2027-01-13T18:00:00Z'));
    expect(apartadoService.cancelarPorVencimiento).toHaveBeenCalled();
    expect(notificador.enviarCupon).not.toHaveBeenCalled();
  });

  it('fuera de la ventana emite el cupón pero no lo avisa', async () => {
    const { s, apartadoService, notificador } = crear([apartado()]);
    const noche = new Date('2027-01-14T04:00:00Z'); // 22:00 local del 13
    expect(await s.revisar(noche)).toBe(0);
    expect(apartadoService.cancelarPorVencimiento).toHaveBeenCalled();
    expect(notificador.enviarCupon).not.toHaveBeenCalled();
  });

  it('al entrar a la ventana manda los cupones pendientes', async () => {
    const { s, cupones, notificador } = crear([]);
    const viejo = {
      id: 'c1',
      codigo: 'CUP-A',
      createdAt: new Date('2027-01-13T04:00:00Z'),
      cuponOrigenId: null,
    };
    const restante = {
      id: 'c2',
      codigo: 'CUP-B',
      createdAt: new Date('2027-01-13T04:00:00Z'),
      cuponOrigenId: 'c0',
    };
    const reciente = {
      id: 'c3',
      codigo: 'CUP-C',
      createdAt: new Date('2027-01-13T17:59:30Z'),
      cuponOrigenId: null,
    };
    cupones.pendientesDeAviso.mockResolvedValue([viejo, restante, reciente]);
    expect(await s.revisar(new Date('2027-01-13T18:00:00Z'))).toBe(2);
    expect(notificador.enviarCupon).toHaveBeenCalledWith(
      viejo,
      'apartado_vencido',
    );
    expect(notificador.enviarCupon).toHaveBeenCalledWith(
      restante,
      'saldo_restante',
    );
    expect(notificador.enviarCupon).not.toHaveBeenCalledWith(
      reciente,
      expect.anything(),
    );
  });

  it('si cancelar falla en uno, sigue con los demás', async () => {
    const { s, apartadoService } = crear([
      apartado(),
      apartado({ id: 'a2', folio: 'AP-2' }),
    ]);
    apartadoService.cancelarPorVencimiento.mockRejectedValueOnce(
      new Error('boom'),
    );
    await s.revisar(new Date('2027-01-13T18:00:00Z'));
    expect(apartadoService.cancelarPorVencimiento).toHaveBeenCalledTimes(2);
  });
});
