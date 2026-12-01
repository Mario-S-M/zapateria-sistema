import { agruparPedidos, describirFaltante } from './stock.helper';

describe('agruparPedidos', () => {
  it('junta las líneas del mismo zapato, color y talla', () => {
    const r = agruparPedidos([
      { zapatoId: 'z1', colorId: 'c1', talla: 24, cantidad: 1 },
      { zapatoId: 'z1', colorId: 'c1', talla: 24, cantidad: 2 },
      { zapatoId: 'z1', colorId: 'c1', talla: 24.5, cantidad: 1 },
    ]);
    expect(r).toEqual([
      { zapatoId: 'z1', colorId: 'c1', talla: 24, cantidad: 3 },
      { zapatoId: 'z1', colorId: 'c1', talla: 24.5, cantidad: 1 },
    ]);
  });

  it('ignora líneas sin color o sin talla (no se controla su stock)', () => {
    const r = agruparPedidos([
      { zapatoId: 'z1', cantidad: 1 },
      { zapatoId: 'z1', colorId: 'c1', cantidad: 1 },
      { zapatoId: 'z1', colorId: 'c1', talla: 24, cantidad: 0 },
      { colorId: 'c1', talla: 24, cantidad: 1 },
    ]);
    expect(r).toEqual([]);
  });

  it('siempre devuelve el mismo orden, sin importar cómo llegaron (evita interbloqueos)', () => {
    const a = { zapatoId: 'zA', colorId: 'c1', talla: 25, cantidad: 1 };
    const b = { zapatoId: 'zB', colorId: 'c1', talla: 22, cantidad: 1 };
    const c = { zapatoId: 'zA', colorId: 'c1', talla: 23, cantidad: 1 };
    expect(agruparPedidos([a, b, c])).toEqual(agruparPedidos([c, b, a]));
    expect(
      agruparPedidos([b, a, c]).map((p) => `${p.zapatoId}${p.talla}`),
    ).toEqual(['zA23', 'zA25', 'zB22']);
  });

  it('trata 24 y 24.0 como la misma talla', () => {
    const r = agruparPedidos([
      { zapatoId: 'z', colorId: 'c', talla: 24, cantidad: 1 },
      { zapatoId: 'z', colorId: 'c', talla: Number('24.0'), cantidad: 1 },
    ]);
    expect(r).toHaveLength(1);
    expect(r[0].cantidad).toBe(2);
  });
});

describe('describirFaltante', () => {
  const base = {
    zapatoId: 'z',
    colorId: 'c',
    talla: 24,
    cantidad: 2,
    nombre: 'Karemboo',
    color: 'Cafe/Beige',
  };
  it('cuando ya no hay', () => {
    expect(describirFaltante({ ...base, disponibles: 0 })).toBe(
      'Karemboo (Cafe/Beige) talla 24: pides 2, ya no hay.',
    );
  });
  it('cuando queda uno', () => {
    expect(describirFaltante({ ...base, disponibles: 1 })).toBe(
      'Karemboo (Cafe/Beige) talla 24: pides 2, solo queda 1.',
    );
  });
  it('cuando quedan varios', () => {
    expect(describirFaltante({ ...base, cantidad: 5, disponibles: 3 })).toBe(
      'Karemboo (Cafe/Beige) talla 24: pides 5, solo quedan 3.',
    );
  });
});
