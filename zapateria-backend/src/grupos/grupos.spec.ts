import { GruposService } from './grupos.service';

function armar(redes: object | null) {
  const publicacion: Record<string, unknown> = { id: 'p', redes, grupos: null };
  const publicaciones = {
    findOne: () => Promise.resolve(publicacion),
    find: () => Promise.resolve([publicacion]),
    update: (_: string, cambios: object) => {
      Object.assign(publicacion, cambios);
      return Promise.resolve();
    },
  };
  const grupos = {
    findOne: () => Promise.resolve({ id: 'g' }),
    find: () => Promise.resolve([{ id: 'g', nombre: 'Mercado' }]),
  };
  return new GruposService(grupos as never, publicaciones as never);
}

describe('grupos de Facebook', () => {
  it('lleva el control de lo compartido y la última vez', async () => {
    const s = armar({ facebook: { id: '1' } });
    await s.marcar('p', 'g', true);
    expect((await s.listar())[0].ultimaVez).toEqual(expect.any(String));
    await s.marcar('p', 'g', false);
    expect((await s.listar())[0].ultimaVez).toBeNull();
  });

  it('no deja marcar lo que no está en Facebook', async () => {
    await expect(armar(null).marcar('p', 'g', true)).rejects.toThrow(
      'Primero publícalo en Facebook',
    );
  });
});
