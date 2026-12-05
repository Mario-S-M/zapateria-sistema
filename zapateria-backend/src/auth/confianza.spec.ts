import { Dispositivo } from '../entities/dispositivo.entity';
import { AuthService } from './auth.service';
import { hashClave } from './cripto';
import { Intentos } from './intentos';

async function preparar() {
  const filas: Dispositivo[] = [];
  const dispositivos = {
    create: (x: Partial<Dispositivo>) => ({ activo: true, ...x }),
    save: (x: Dispositivo) => {
      if (!x.id) filas.push(Object.assign(x, { id: `d${filas.length}` }));
      return Promise.resolve(x);
    },
    findOne: ({ where }: { where: Partial<Dispositivo> }) =>
      Promise.resolve(
        filas.find((f) =>
          Object.entries(where).every(
            ([k, v]) => f[k as keyof Dispositivo] === v,
          ),
        ) ?? null,
      ),
    update: (id: string, c: Partial<Dispositivo>) => {
      Object.assign(filas.find((f) => f.id === id)!, c);
      return Promise.resolve();
    },
  };
  const claveHash = await hashClave('clave1234');
  const usuarios = {
    find: () =>
      Promise.resolve([{ id: 'u', claveHash, permiteCompartida: true }]),
  };

  const codigos = {
    activo: () => true,
    enviar: jest.fn().mockResolvedValue({ requiereCodigo: true }),
    verificar: jest
      .fn()
      .mockResolvedValue({ nombre: 'Mario · Mac', plataforma: 'web' }),
  };
  const s = new AuthService(
    usuarios as never,
    dispositivos as never,
    new Intentos(),
    codigos as never,
    { aviso: jest.fn() } as never,
    {
      porNombre: () => Promise.resolve(null),
      porId: () => Promise.resolve(null),
    } as never,
  );
  const login = (confianza?: string, contrasena = 'clave1234') =>
    s.login(
      { nombre: 'Mario', contrasena, dispositivo: 'Mac', confianza },
      '1',
    );
  return { s, filas, codigos, login };
}

describe('equipo de confianza', () => {
  it('pide código solo la primera vez, incluso tras cerrar sesión', async () => {
    const t = await preparar();
    await t.login();
    expect(t.codigos.enviar).toHaveBeenCalledTimes(1);
    const { confianza } = await t.s.verificarCodigo('d', '123456');
    await t.s.cerrar(t.filas[0]);
    const otra = await t.login(confianza);
    expect(otra).toHaveProperty('token');
    expect(t.codigos.enviar).toHaveBeenCalledTimes(1);
    expect(t.filas).toHaveLength(1);
  });

  it('la confianza no sustituye a la contraseña', async () => {
    const t = await preparar();
    const { confianza } = await t.s.verificarCodigo('d', '123456');
    await expect(t.login(confianza, 'equivocada')).rejects.toThrow(
      'incorrectos',
    );
  });

  it('quitar el equipo o dejar vencer la confianza vuelve a pedir código', async () => {
    const t = await preparar();
    const { confianza } = await t.s.verificarCodigo('d', '123456');
    t.filas[0].confianzaExpira = new Date(Date.now() - 1000);
    await t.login(confianza);
    t.filas[0].confianzaExpira = new Date(Date.now() + 100000);
    await t.s.revocar('d0');
    await t.login(confianza);
    expect(t.codigos.enviar).toHaveBeenCalledTimes(2);
  });
});
