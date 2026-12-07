import { buscarAlternativas, buscarOpciones, FilaCatalogo } from './catalogo';
import { salidasDeOpciones } from './opciones';
import { pideMas } from './whatsapp.service';

const fila = (id: string, cant: number): FilaCatalogo => ({
  zapatoId: id,
  nombre: `Bota ${id}`,
  modelo: '1',
  categoria: 'Botas',
  foto: null,
  precioBase: 300,
  rangos: [],
  color: 'Negro',
  talla: 27,
  cantidad: cant,
});

const criterios = {
  tipo: 'bota',
  color: null,
  colorTexto: null,
  talla: null,
  publico: null,
};

describe('«más» opciones', () => {
  it('entiende las formas de pedir más', () => {
    for (const t of [
      'más',
      'mas',
      'Otras',
      'ver más',
      'quiero ver más opciones',
    ]) {
      expect(pideMas(t)).toBe(true);
    }
    for (const t of ['más barato', 'no me gusta', 'la 2', 'hola']) {
      expect(pideMas(t)).toBe(false);
    }
  });

  it('la segunda página trae las siguientes y no repite', () => {
    const filas = ['a', 'b', 'c', 'd', 'e'].map((id, i) => fila(id, 10 - i));
    const p1 = buscarOpciones(criterios, filas);
    const p2 = buscarOpciones(criterios, filas, 3, 3);
    expect(p1.opciones.map((o) => o.zapatoId)).toEqual(['a', 'b', 'c']);
    expect(p2.opciones.map((o) => o.zapatoId)).toEqual(['d', 'e']);
  });

  it('el aviso ya no pide color ni talla; invita a escribir «más»', () => {
    const filas = ['a', 'b', 'c', 'd', 'e'].map((id, i) => fila(id, 10 - i));
    const s1 = salidasDeOpciones(
      criterios,
      buscarOpciones(criterios, filas),
      'texto',
      (r) => r,
    );
    const b1 = s1[s1.length - 1] as { texto: string };
    expect(b1.texto).toContain('¿O buscabas algo diferente?');
    expect(b1.texto).toContain('También tengo 2 más: escribe «más»');
    expect(b1.texto).not.toMatch(/dime color o talla/);
    const s2 = salidasDeOpciones(
      criterios,
      buscarOpciones(criterios, filas, 3, 3),
      'texto',
      (r) => r,
    );
    expect((s2[0] as { texto: string }).texto).toContain('otras opciones');
    expect((s2[s2.length - 1] as { texto: string }).texto).not.toMatch(/más/);
  });
});

describe('alternativas en lugar de «ya no hay»', () => {
  const con = (
    id: string,
    talla: number,
    color: string,
    cant = 5,
  ): FilaCatalogo => ({
    ...fila(id, cant),
    talla,
    color,
  });
  const c = { ...criterios, color: 'negr', colorTexto: 'negra', talla: 19 };

  it('si no hay en ese color, ofrece el mismo número en otros colores', () => {
    const filas = [
      con('a', 19, 'Negro'),
      con('b', 19, 'Rojo'),
      con('c', 19, 'Azul'),
    ];
    const r = buscarAlternativas(c, filas, ['a']);
    expect(r.alternativa).toBe('otro_color');
    expect(r.opciones.map((o) => o.zapatoId).sort()).toEqual(['b', 'c']);
  });

  it('si tampoco, ofrece tallas cercanas; y sin repetir lo ya visto', () => {
    const filas = [
      con('a', 19, 'Negro'),
      con('b', 20, 'Rojo'),
      con('c', 25, 'Rojo'),
    ];
    const r = buscarAlternativas(c, filas, ['a']);
    expect(r.alternativa).toBe('cerca');
    expect(r.opciones.map((o) => o.zapatoId)).toEqual(['b']);
  });

  it('al final ofrece otras tallas y nunca repite', () => {
    const filas = [con('a', 19, 'Negro'), con('c', 25, 'Rojo')];
    const r = buscarAlternativas(c, filas, ['a']);
    expect(r.alternativa).toBe('otras_tallas');
    expect(r.opciones.map((o) => o.zapatoId)).toEqual(['c']);
    expect(buscarAlternativas(c, filas, ['a', 'c']).opciones).toHaveLength(0);
  });

  it('el texto de la alternativa es positivo y pregunta', () => {
    const filas = [con('a', 19, 'Negro'), con('b', 19, 'Rojo')];
    const r = buscarAlternativas(c, filas, ['a']);
    const s = salidasDeOpciones(c, r, 'texto', (x) => x);
    expect((s[0] as { texto: string }).texto).toMatch(
      /^Mira, hay más opciones/,
    );
    expect((s[s.length - 1] as { texto: string }).texto).toContain(
      '¿O buscabas algo diferente?',
    );
  });

  it('con niña pedida, las alternativas no incluyen lo que no tiene género marcado', () => {
    const k = { ...criterios, genero: 'nina' as const, talla: 19 };
    const filas = [
      { ...con('a', 19, 'Rojo'), caracteristicas: ['nina'] },
      { ...con('b', 19, 'Azul'), caracteristicas: ['nino'] },
      { ...con('c', 19, 'Verde'), caracteristicas: [] },
      { ...con('d', 20, 'Rosa'), caracteristicas: ['unisex'] },
    ];
    const r = buscarAlternativas(k, filas, ['a']);
    expect(r.opciones.map((o) => o.zapatoId)).toEqual(['d']);
  });
});
