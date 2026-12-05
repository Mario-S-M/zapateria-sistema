import { CorreoService } from '../correo/correo.service';
import { CodigoAcceso } from '../entities/codigo-acceso.entity';
import { CodigosService } from './codigos.service';
import { Intentos } from './intentos';

/** Repositorio en memoria con lo que usa el servicio. */
function repo() {
  let fila: CodigoAcceso;
  return {
    delete: jest.fn(),
    create: (x: Partial<CodigoAcceso>) => ({ intentos: 0, usado: false, ...x }),
    save: (x: CodigoAcceso) => Promise.resolve((fila = { ...x, id: 'd1' })),
    update: (_: unknown, cambios: Partial<CodigoAcceso>) => {
      if (cambios.usado && fila.usado) return Promise.resolve({ affected: 0 });
      Object.assign(fila, cambios);
      return Promise.resolve({ affected: 1 });
    },
    findOne: () => Promise.resolve({ ...fila }),
    createQueryBuilder: () => {
      const q = {
        update: () => q,
        set: () => q,
        where: () => q,
        execute: () =>
          Promise.resolve({
            affected: fila.intentos < 5 ? (fila.intentos++, 1) : 0,
          }),
      };
      return q;
    },
    fila: () => fila,
  };
}

function preparar() {
  let enviado = '';
  const correo = {
    configurado: () => true,
    destinoOculto: () => 'ma***@x.com',
    enviar: (_para: string, asunto: string) => {
      enviado = /\d{6}/.exec(asunto)![0];
      return Promise.resolve();
    },
  } as unknown as CorreoService;
  const r = repo();
  const s = new CodigosService(r as never, correo, new Intentos());
  return { s, r, codigo: () => enviado };
}

describe('código por correo', () => {
  it('acepta el código correcto una sola vez y no lo guarda en claro', async () => {
    const t = preparar();
    const d = await t.s.enviar('Caja', 'web', '1');
    expect(t.r.fila().codigoHash).not.toContain(t.codigo());
    await expect(t.s.verificar(d.desafio, t.codigo())).resolves.toMatchObject({
      nombre: 'Caja',
      plataforma: 'web',
    });
    await expect(t.s.verificar(d.desafio, t.codigo())).rejects.toThrow(
      'venció',
    );
  });

  it('tras 5 intentos ya no sirve ni el correcto', async () => {
    const t = preparar();
    const d = await t.s.enviar('Caja', 'web', '1');
    const malo = t.codigo() === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      await expect(t.s.verificar(d.desafio, malo)).rejects.toThrow(
        'incorrecto',
      );
    }
    await expect(t.s.verificar(d.desafio, t.codigo())).rejects.toThrow(
      'Demasiados',
    );
  });

  it('un código para recuperar no sirve para entrar, ni al revés', async () => {
    const t = preparar();
    const d = await t.s.enviar('dueno', '', '1', 'recuperar');
    await expect(t.s.verificar(d.desafio, t.codigo())).rejects.toThrow(
      'venció',
    );
    await expect(
      t.s.verificar(d.desafio, t.codigo(), 'recuperar'),
    ).resolves.toMatchObject({ nombre: 'dueno' });
  });

  it('limita los correos por dirección', async () => {
    const t = preparar();
    for (let i = 0; i < 5; i++) await t.s.enviar('Caja', 'web', '9');
    await expect(t.s.enviar('Caja', 'web', '9')).rejects.toThrow(
      'Demasiados intentos',
    );
  });
});
