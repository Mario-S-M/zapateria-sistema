import {
  armarFicha,
  coloresAjenos,
  etiquetas,
  precioParaTalla,
  resumirTallas,
  textoFicha,
} from './ficha';

const rangos = [
  { medidaInicio: 12, medidaFin: 14, precioPublico: 300 },
  { medidaInicio: 15, medidaFin: 17, precioPublico: 350 },
];

describe('ficha de publicación', () => {
  it('resuelve el precio por talla igual que la app', () => {
    expect(precioParaTalla(14.5, rangos, 500)).toBe(300);
    expect(precioParaTalla(15, rangos, 500)).toBe(350);
    expect(precioParaTalla(19, rangos, 500)).toBe(500);
    expect(precioParaTalla(10, rangos, 500)).toBe(500);
  });

  it('solo incluye tallas y colores con existencia', () => {
    const ficha = armarFicha(
      [
        { talla: 13, cantidad: 2, color: 'Negro' },
        { talla: 16, cantidad: 1, color: 'Café' },
        { talla: 17, cantidad: 0, color: 'Rojo' },
      ],
      rangos,
      500,
    );
    expect(ficha.tallas).toEqual([13, 16]);
    expect(ficha.colores).toEqual(['Café', 'Negro']);
    expect(ficha.stock).toBe(3);
    expect(ficha.precio).toBe(300);
    expect(textoFicha(ficha)).toContain('🎨 Colores: Café, Negro');
    expect(textoFicha(ficha)).toContain('💲 16: $350');
    expect(textoFicha(ficha)).not.toContain('Rojo');
  });

  it('usa el precio base sin existencias', () => {
    expect(armarFicha([], rangos, 500).precio).toBe(500);
  });

  it('detecta colores que no hay en existencia', () => {
    expect(
      coloresAjenos('Botas negras con vivos rosados', ['Negro/Gris']),
    ).toEqual(['rosa']);
    expect(coloresAjenos('Tono café y suela beige', ['Cafe/Beige'])).toEqual(
      [],
    );
  });

  it('arma las etiquetas con la categoría', () => {
    expect(etiquetas('Bota de Plástico')).toBe(
      '#ZapateriaLaProdigiosa #Morelia #BotaDePlastico',
    );
    expect(etiquetas(null)).toBe('#ZapateriaLaProdigiosa #Morelia');
  });

  it('resume tallas seguidas y respeta los huecos', () => {
    expect(resumirTallas([13, 13.5, 14, 15, 16, 19, 22, 23])).toBe(
      '13 a 16, 19, 22 a 23',
    );
  });
});
