import {
  diasRestantes,
  diezDigitos,
  enHorarioDeAvisos,
  etapaPendiente,
  extiende,
  venceDesde,
  whatsappDeTelefonoMx,
} from './reglas';

describe('reglas de apartado', () => {
  it('vence 30 días después de la fecha del apartado', () => {
    const v = venceDesde(new Date('2026-12-12T19:00:00Z'));
    expect(v.toISOString()).toBe('2027-01-11T19:00:00.000Z');
  });

  it('solo un abono MAYOR a $50 extiende el apartado', () => {
    expect(extiende(49.99)).toBe(false);
    expect(extiende(50)).toBe(false);
    expect(extiende(50.01)).toBe(true);
    expect(extiende(300)).toBe(true);
  });

  it('cuenta los días de calendario en hora de Morelia', () => {
    // 23:30 del 10 (Morelia) = 05:30Z del 11
    const ahora = new Date('2026-12-11T05:30:00Z');
    expect(diasRestantes(new Date('2026-12-17T20:00:00Z'), ahora)).toBe(7);
    expect(diasRestantes(new Date('2026-12-10T20:00:00Z'), ahora)).toBe(0);
    expect(diasRestantes(new Date('2026-12-09T20:00:00Z'), ahora)).toBe(-1);
  });

  it('manda 15 días, 1 semana y el día del vencimiento, una vez cada uno', () => {
    expect(etapaPendiente(15, {})).toBe('d15');
    expect(etapaPendiente(15, { d15: 'x' })).toBeNull();
    expect(etapaPendiente(14, {})).toBe('d15'); // alcance si ayer no corrió
    expect(etapaPendiente(7, {})).toBe('d7');
    expect(etapaPendiente(6, { d7: 'x' })).toBeNull();
    expect(etapaPendiente(0, { d15: 'x', d7: 'x' })).toBe('hoy');
    expect(etapaPendiente(0, { hoy: 'x' })).toBeNull();
  });

  it('no avisa en días intermedios ni después del vencimiento', () => {
    for (const d of [30, 20, 13, 10, 8, 5, 3, 1, -1, -5]) {
      expect(etapaPendiente(d, {})).toBeNull();
    }
  });

  it('un apartado ya cercano al vencer no recibe avisos de etapas que pasaron', () => {
    // al migrar un apartado con 10 días restantes: no sale el de 15 días
    expect(etapaPendiente(10, {})).toBeNull();
  });

  it('solo manda entre 10:00 y 19:00 de Morelia', () => {
    expect(enHorarioDeAvisos(new Date('2026-12-12T15:59:00Z'))).toBe(false); // 09:59
    expect(enHorarioDeAvisos(new Date('2026-12-12T16:00:00Z'))).toBe(true); // 10:00
    expect(enHorarioDeAvisos(new Date('2026-12-13T00:59:00Z'))).toBe(true); // 18:59
    expect(enHorarioDeAvisos(new Date('2026-12-13T01:00:00Z'))).toBe(false); // 19:00
  });

  it('arma el número de WhatsApp de un teléfono de México', () => {
    expect(whatsappDeTelefonoMx('4431234567')).toBe('whatsapp:+524431234567');
    expect(whatsappDeTelefonoMx('52 443 123 4567')).toBe(
      'whatsapp:+524431234567',
    );
    expect(whatsappDeTelefonoMx('12345')).toBeNull();
    expect(whatsappDeTelefonoMx(null)).toBeNull();
  });

  it('compara por los últimos 10 dígitos (con o sin el 1 antiguo)', () => {
    expect(diezDigitos('whatsapp:+524431234567')).toBe('4431234567');
    expect(diezDigitos('whatsapp:+5214431234567')).toBe('4431234567');
  });
});
