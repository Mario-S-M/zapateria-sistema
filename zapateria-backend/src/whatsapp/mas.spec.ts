import { buscarOpciones, FilaCatalogo } from './catalogo';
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
    expect(b1.texto).toContain(
      'Tengo 2 más. Si ninguna te convence, escribe «más»',
    );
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
