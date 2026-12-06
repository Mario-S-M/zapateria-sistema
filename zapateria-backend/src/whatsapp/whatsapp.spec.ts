import { armarFicha } from '../publicacion/ficha';
import {
  buscarModelos,
  leerColor,
  leerTalla,
  respuestaProducto,
} from './consulta';
import { firmaTwilio, firmaValida, twiml } from './firma';

const URL = 'https://aragorn-system.com/api/whatsapp/webhook';
const productos = [
  { id: '1', nombre: 'Karemboo', modelo: '090' },
  { id: '2', nombre: 'Karemboo', modelo: '120' },
  { id: '3', nombre: 'Paola', modelo: '3200' },
];

describe('firma de Twilio', () => {
  it('acepta la firma correcta y rechaza cualquier cambio', () => {
    const params = { Body: 'Karemboo 090', From: 'whatsapp:+5215555555555' };
    const firma = firmaTwilio('secreto', URL, params);
    expect(firmaValida('secreto', URL, params, firma)).toBe(true);
    expect(firmaValida('otro', URL, params, firma)).toBe(false);
    expect(firmaValida('secreto', URL, { ...params, Body: 'x' }, firma)).toBe(
      false,
    );
    expect(firmaValida('secreto', URL, params, undefined)).toBe(false);
  });

  it('escapa el texto de la respuesta', () => {
    expect(twiml('a < b & c')).toContain('a &lt; b &amp; c');
  });
});

describe('consulta de WhatsApp', () => {
  it('encuentra el modelo aunque haya relleno, acentos o mayúsculas', () => {
    expect(
      buscarModelos(
        'Hola, me interesa la bota KAREMBOO 090 talla 16',
        productos,
      ),
    ).toEqual([productos[0]]);
    expect(buscarModelos('karemboo', productos)).toHaveLength(2);
    expect(buscarModelos('zapatos rojos', productos)).toEqual([]);
  });

  it('lee talla y color', () => {
    expect(leerTalla('Karemboo 090 talla 16.5 color café', '090')).toBe(16.5);
    expect(leerTalla('karemboo 090 17', '090')).toBe(17);
    expect(leerTalla('karemboo 090', '090')).toBeNull();
    expect(leerColor('la quiero en CAFÉ', ['Cafe/Beige', 'Negro/Gris'])).toBe(
      'Cafe/Beige',
    );
  });

  const ficha = armarFicha(
    [
      { talla: 15, cantidad: 2, color: 'Cafe/Beige' },
      { talla: 18, cantidad: 1, color: 'Negro/Gris' },
    ],
    [
      { medidaInicio: 13, medidaFin: 17, precioPublico: 368 },
      { medidaInicio: 18, medidaFin: 21, precioPublico: 378 },
    ],
    358,
  );
  const dar = (texto: string) =>
    respuestaProducto(productos[0], ficha, [], 358, texto);

  it('confirma existencias con el precio de la talla', () => {
    expect(dar('karemboo 090 talla 15 cafe')).toContain(
      'Sí tenemos talla 15 en Cafe/Beige',
    );
  });

  it('avisa cuando no hay esa talla y dice cuáles sí', () => {
    const r = dar('karemboo 090 talla 18 cafe');
    expect(r).toContain('no tenemos talla 18 en Cafe/Beige');
    expect(r).toContain('Tallas disponibles: 15');
  });

  it('con solo el color dice sus tallas y pregunta la talla', () => {
    const r = dar('Hola, me interesa la bota Karemboo 090 color Negro/Gris');
    expect(r).toContain('Sí tenemos Negro/Gris');
    expect(r).toContain('Tallas (MX): 18');
    expect(r).toContain('¿Qué talla buscas?');
    expect(dar('karemboo 090 color rojo')).toContain(
      'Colores: Cafe/Beige, Negro/Gris',
    );
  });

  it('sin talla resume precios, colores y tallas', () => {
    const r = dar('karemboo 090');
    expect(r).toContain('Colores: Cafe/Beige, Negro/Gris');
    expect(r).toContain('Tallas (MX): 15, 18');
  });
});
