import { Cuenta } from '../entities/cuenta.entity';
import { Dispositivo } from '../entities/dispositivo.entity';
import { AuthService } from './auth.service';
import { hashClave } from './cripto';
import { claveDeNombre, CuentasService } from './cuentas.service';
import { Intentos } from './intentos';

async function preparar(permiteCompartida = true) {
  const cuenta = {
    id: 'c1',
    nombre: 'Araceli',
    clave: 'araceli',
    correo: 'ara@x.com',
    contrasenaHash: await hashClave('propia1234'),
    activa: true,
    debeCambiar: false,
  } as Cuenta;
  const claveHash = await hashClave('tienda1234');
  const filas: Dispositivo[] = [];
  const codigos = {
    activo: () => true,
    enviar: jest.fn().mockResolvedValue({ requiereCodigo: true }),
  };
  const s = new AuthService(
    {
      find: () => Promise.resolve([{ id: 'u', claveHash, permiteCompartida }]),
    } as never,
    {
      findOne: () => Promise.resolve(filas[0] ?? null),
      save: jest.fn(),
    } as never,
    new Intentos(),
    codigos as never,
    { aviso: jest.fn() } as never,
    {
      porNombre: (n: string) =>
        Promise.resolve(claveDeNombre(n) === 'araceli' ? cuenta : null),
    } as never,
  );
  const login = (nombre: string, contrasena: string, confianza?: string) =>
    s.login({ nombre, contrasena, dispositivo: 'Mac', confianza }, '1');
  return { cuenta, filas, codigos, login };
}

describe('cuentas personales', () => {
  it('compara nombres sin acentos ni mayúsculas', () => {
    expect(claveDeNombre('  MARÍA   José ')).toBe('maria jose');
  });

  it('con cuenta no sirve la contraseña compartida, y el código va a su correo', async () => {
    const t = await preparar();
    await expect(t.login('Araceli', 'tienda1234')).rejects.toThrow(
      'incorrectos',
    );
    await t.login('ARACELI', 'propia1234');
    expect(t.codigos.enviar).toHaveBeenCalledWith(
      'Araceli · Mac',
      'desconocida',
      '1',
      'acceso',
      { cuentaId: 'c1', correo: 'ara@x.com' },
    );
  });

  it('una cuenta desactivada no entra', async () => {
    const t = await preparar();
    t.cuenta.activa = false;
    await expect(t.login('Araceli', 'propia1234')).rejects.toThrow(
      'incorrectos',
    );
  });

  it('al apagar la compartida, otros nombres ya no entran', async () => {
    const t = await preparar(false);
    await expect(t.login('Cualquiera', 'tienda1234')).rejects.toThrow(
      'incorrectos',
    );
  });

  it('la confianza de otra persona en el mismo equipo no evita el código', async () => {
    const t = await preparar();
    t.filas.push({
      cuentaId: null,
      confianzaExpira: new Date(Date.now() + 10000),
    } as Dispositivo);
    await t.login('Araceli', 'propia1234', 'de-otro');
    expect(t.codigos.enviar).toHaveBeenCalled();
  });

  it('no deja apagar la compartida sin cuentas', async () => {
    const s = new CuentasService(
      { count: () => Promise.resolve(0) } as never,
      {} as never,
      {} as never,
    );
    await expect(s.compartida(false)).rejects.toThrow('al menos una cuenta');
  });
});
