import { hashClave, hashToken, nuevoToken, verificarClave } from './cripto';
import { Intentos } from './intentos';

describe('claves y tokens', () => {
  it('verifica la clave correcta y rechaza otra', async () => {
    const h = await hashClave('secreta-123');
    expect(h).not.toContain('secreta');
    expect(await verificarClave('secreta-123', h)).toBe(true);
    expect(await verificarClave('secreta-124', h)).toBe(false);
    expect(await verificarClave('x', 'basura')).toBe(false);
  });

  it('genera tokens distintos y guarda solo su hash', () => {
    const t = nuevoToken();
    expect(t).not.toBe(nuevoToken());
    expect(hashToken(t)).toHaveLength(64);
    expect(hashToken(t)).not.toContain(t);
  });

  it('bloquea tras 5 fallos y libera a los 15 minutos', () => {
    const i = new Intentos();
    for (let n = 0; n < 5; n++) i.fallo('a', 1000);
    expect(() => i.revisar('a', 5, 2000)).toThrow('Demasiados intentos');
    expect(() => i.revisar('b', 5, 2000)).not.toThrow();
    expect(() => i.revisar('a', 5, 1000 + 15 * 60 * 1000)).not.toThrow();
  });
});
