import { historial, proximoReinicio } from './cuota';

describe('cuota de IA', () => {
  const ahora = new Date('2026-12-04T19:30:00Z');

  it('se reinicia a la siguiente medianoche UTC', () => {
    expect(proximoReinicio(ahora).toISOString()).toBe(
      '2026-12-05T00:00:00.000Z',
    );
  });

  it('agrupa por día de México y rellena los vacíos', () => {
    const dias = historial(
      [
        { ok: true, createdAt: new Date('2026-12-04T18:00:00Z') },
        { ok: false, createdAt: new Date('2026-12-04T03:00:00Z') },
      ],
      ahora,
    );
    expect(dias).toHaveLength(7);
    expect(dias[6]).toEqual({
      fecha: '2026-12-04',
      generadas: 1,
      locales: 0,
      fallidas: 0,
    });
    expect(dias[5]).toEqual({
      fecha: '2026-12-03',
      generadas: 0,
      locales: 0,
      fallidas: 1,
    });
  });
});
