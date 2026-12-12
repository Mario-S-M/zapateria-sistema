import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { Apartado } from '../entities/apartado.entity';
import { CreateApartadoDto } from '../dto/apartado.dto';
import { pideApartado, textoApartados } from './apartado.bot';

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

  it('resume el apartado con saldo, fecha y la regla de los $50', () => {
    const a = {
      folio: 'AP-1',
      total: 1130,
      vence: new Date('2027-01-11T19:00:00Z'),
      abonos: [{ monto: 300 }],
      items: [{ talla: 25, zapato: { nombre: 'Sandalia', modelo: '1200' } }],
    } as unknown as Apartado;
    const t = textoApartados([a], new Date('2027-01-04T19:00:00Z'));
    expect(t).toContain('AP-1');
    expect(t).toContain('Sandalia 1200 · talla 25');
    expect(t).toContain('Saldo: $830.00');
    expect(t).toContain('en 7 días');
    expect(t).toContain('más de $50');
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
