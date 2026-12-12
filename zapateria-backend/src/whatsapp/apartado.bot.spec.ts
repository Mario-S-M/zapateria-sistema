import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { Apartado } from '../entities/apartado.entity';
import { CreateApartadoDto } from '../dto/apartado.dto';
import { Cupon } from '../entities/cupon.entity';
import {
  COMO_ABONAR,
  pideApartado,
  pideCupon,
  textoApartados,
  textoCupones,
} from './apartado.bot';

describe('apartado en el bot', () => {
  it('reconoce cuando el cliente pregunta por su apartado', () => {
    for (const t of [
      'Quiero saber de mi apartado',
      'cuánto debo?',
      'Cuando vence',
      'ver mi apartado',
    ]) {
      expect(pideApartado(t)).toBe(true);
    }
    expect(pideApartado('quiero apartar unas botas')).toBe(false);
    expect(pideApartado('hola')).toBe(false);
  });

  it('resume el apartado con saldo, fecha y cuánto abonar para extender', () => {
    const a = {
      folio: 'AP-1',
      total: 1130,
      extendido: false,
      vence: new Date('2027-01-11T19:00:00Z'),
      abonos: [{ monto: 300 }],
      items: [{ talla: 25, zapato: { nombre: 'Sandalia', modelo: '1200' } }],
    } as unknown as Apartado;
    const t = textoApartados([a], new Date('2027-01-04T19:00:00Z'));
    expect(t).toContain('AP-1');
    expect(t).toContain('Sandalia 1200 · talla 25');
    expect(t).toContain('Saldo: $830.00');
    expect(t).toContain('en 7 días');
    expect(t).toContain('abona $415.00 o más');
    expect(t).toContain('una sola vez');
    expect(t).toContain('cupón de 6 meses');
  });

  it('si ya se extendió, dice que no puede extenderse otra vez', () => {
    const a = {
      folio: 'AP-2',
      total: 500,
      extendido: true,
      vence: new Date('2027-01-11T19:00:00Z'),
      abonos: [{ monto: 100 }],
      items: [],
    } as unknown as Apartado;
    const t = textoApartados([a], new Date('2027-01-04T19:00:00Z'));
    expect(t).toContain('ya no puede extenderse otra vez');
    expect(t).not.toContain('abona $');
  });

  it('explica qué pasa si vence', () => {
    expect(COMO_ABONAR).toContain('se cancela');
    expect(COMO_ABONAR).toContain('cupón de 6 meses');
  });
});

describe('cupón en el bot', () => {
  it('reconoce cuando pregunta por su cupón', () => {
    for (const t of [
      'mi cupón',
      'Mis cupones',
      'cuánto tengo en cupón?',
      'tengo cupón?',
    ]) {
      expect(pideCupon(t)).toBe(true);
    }
    expect(pideCupon('quiero apartar unas botas')).toBe(false);
    expect(pideCupon('mi apartado')).toBe(false);
  });

  it('muestra monto, vigencia y que se presenta el QR en tienda', () => {
    const c = {
      codigo: 'CUP-7K2M9XQ4TD8R',
      saldo: 50,
      vence: new Date('2027-06-12T18:00:00Z'),
    } as unknown as Cupon;
    const t = textoCupones([c]);
    expect(t).toContain('CUP-7K2M9XQ4TD8R');
    expect(t).toContain('$50.00');
    expect(t).toContain('12 de junio de 2027');
    expect(t).toContain('QR en la tienda');
  });
});

describe('teléfono del apartado', () => {
  const base = {
    folio: 'AP-1',
    clienteNombre: 'María',
    tipoPrecio: 'PUBLICO',
    items: [{ zapatoId: 'z', cantidad: 1, precioUnitario: 100 }],
  };
  const errores = async (extra: object) =>
    (
      await validate(plainToInstance(CreateApartadoDto, { ...base, ...extra }))
    ).map((e) => e.property);

  it('es obligatorio', async () => {
    expect(await errores({})).toContain('clienteTelefono');
    expect(await errores({ clienteTelefono: '' })).toContain('clienteTelefono');
    expect(await errores({ clienteTelefono: '123' })).toContain(
      'clienteTelefono',
    );
  });

  it('acepta 10 dígitos con guiones o espacios', async () => {
    expect(await errores({ clienteTelefono: '44-31-23 45 67' })).not.toContain(
      'clienteTelefono',
    );
  });
});
