import { correoAviso } from './paginas';
import { elegir, tocaAvisar } from './ritmo';

// 15:00 en México.
const ahora = new Date('2026-12-05T21:00:00Z');
const hace = (min: number) => new Date(ahora.getTime() - min * 60000);
const compartido = (publicacionId: string, grupoId: string, min: number) => ({
  publicacionId,
  grupoId,
  fecha: hace(min),
});
const aviso = (estado: string, min: number, grupoId = 'g1') => ({
  publicacionId: 'z',
  grupoId,
  estado,
  createdAt: hace(min),
});

describe('aviso de grupos', () => {
  it('respeta la hora de pausa, los pendientes y el horario', () => {
    expect(tocaAvisar([compartido('a', 'g1', 30)], [], ahora)).toBe(false);
    expect(tocaAvisar([compartido('a', 'g1', 70)], [], ahora)).toBe(true);
    expect(tocaAvisar([], [aviso('pendiente', 100)], ahora)).toBe(false);
    expect(tocaAvisar([], [aviso('pendiente', 200)], ahora)).toBe(true);
    expect(tocaAvisar([], [aviso('saltado', 70)], ahora)).toBe(true);
    expect(tocaAvisar([], [], new Date('2026-12-06T04:00:00Z'))).toBe(false);
  });

  it('no pasa de cuatro al día', () => {
    const cuatro = [300, 240, 180, 120].map((m) => compartido('a', 'g1', m));
    expect(tocaAvisar(cuatro, [], ahora)).toBe(false);
  });

  it('elige otro calzado y un grupo no saltado', () => {
    const publicados = [
      { id: 'a', fecha: '2' },
      { id: 'b', fecha: '1' },
    ];
    const grupos = [{ id: 'g1' }, { id: 'g2' }, { id: 'g3' }];
    expect(
      elegir(
        grupos,
        publicados,
        [compartido('a', 'g1', 70)],
        [aviso('saltado', 80, 'g2')],
        ahora,
      ),
    ).toEqual({ grupoId: 'g3', publicacionId: 'b' });
  });

  it('escapa lo que va en el correo', () => {
    const html = correoAviso({
      titulo: '<b>x</b>',
      grupo: 'G',
      grupoUrl: 'https://f/g',
      publicacionUrl: 'https://f/p',
      texto: 't',
      responderUrl: 'https://x/api/avisos/t',
    });
    expect(html).not.toContain('<b>x</b>');
    expect(html).toContain('https://x/api/avisos/t');
  });
});
