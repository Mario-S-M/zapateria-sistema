import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cuandoToca, elegir, textoParaGrupo } from './elegir.mjs';

const ahora = new Date(2026, 11, 5, 15, 0);
const hace = (min) => new Date(ahora.getTime() - min * 60000);
const zapato = (id, grupos = {}, extra = {}) => ({
  zapatoId: id,
  stock: 3,
  precios: [{}],
  publicacion: {
    titulo: id,
    precio: 100,
    descripcion: 'x',
    grupos,
    redes: { facebook: { url: 'https://fb/' + id, fecha: '2026-12-05' } },
  },
  ...extra,
});

test('espera una hora desde el último anuncio', () => {
  assert.deepEqual(cuandoToca([{ fecha: hace(20) }], ahora), new Date(2026, 11, 5, 15, 40));
  assert.deepEqual(cuandoToca([{ fecha: hace(90) }], ahora), ahora);
});

test('al llegar al máximo del día o de noche pasa a mañana', () => {
  const cuatro = [300, 240, 180, 120].map((m) => ({ fecha: hace(m) }));
  assert.deepEqual(cuandoToca(cuatro, ahora), new Date(2026, 11, 6, 9));
  assert.deepEqual(cuandoToca([], new Date(2026, 11, 5, 22)), new Date(2026, 11, 6, 9));
});

test('elige un grupo sin anuncios y un calzado distinto al de hoy', () => {
  const resumen = [zapato('a', { g1: hace(70).toISOString() }), zapato('b'), zapato('c', {}, { stock: 0 })];
  const grupos = [{ id: 'g1', ultimaVez: hace(70).toISOString() }, { id: 'g2', ultimaVez: null }];
  const r = elegir(grupos, resumen, ahora);
  assert.equal(r.grupo.id, 'g2');
  assert.equal(r.zapato.zapatoId, 'b');
  assert.equal(elegir(grupos, resumen, ahora, new Set(['g1', 'g2'])), null);
});

test('el texto lleva precio y enlace', () => {
  assert.equal(textoParaGrupo(zapato('a', {}, { precios: [{}, {}] })), 'a\nDesde $100\n\nx\n\nhttps://fb/a');
});
