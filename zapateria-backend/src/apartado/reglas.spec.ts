import {
  diasRestantes,
  diezDigitos,
  enHorarioDeAvisos,
  etapaPendiente,
  extiende,
  montoParaExtender,
  sumarMeses,
  venceCupon,
  venceDesde,
  whatsappDeTelefonoMx,
  yaVencio,
} from './reglas';

describe('reglas de apartado', () => {
  it('vence un mes de calendario después del apartado, con la misma hora', () => {
    const v = venceDesde(new Date('2026-12-12T19:06:00Z'));
    expect(v.toISOString()).toBe('2027-01-12T19:06:00.000Z');
  });

  describe('sumarMeses', () => {
    it('31 de enero + 1 mes = 28 de febrero', () => {
      const v = sumarMeses(new Date('2027-01-31T19:00:00Z'), 1);
      expect(v.toISOString()).toBe('2027-02-28T19:00:00.000Z');
    });
    it('en año bisiesto = 29 de febrero', () => {
      const v = sumarMeses(new Date('2028-01-31T19:00:00Z'), 1);
      expect(v.toISOString()).toBe('2028-02-29T19:00:00.000Z');
    });
    it('cruza de año', () => {
      expect(
        sumarMeses(new Date('2026-12-12T19:00:00Z'), 1).toISOString(),
      ).toBe('2027-01-12T19:00:00.000Z');
      expect(
        sumarMeses(new Date('2026-11-30T19:00:00Z'), 3).toISOString(),
      ).toBe('2027-02-28T19:00:00.000Z');
    });
    it('conserva la hora local de Morelia (noche que ya es otro día en UTC)', () => {
      // 22:30 en Morelia del 31 ene = 04:30Z del 1 feb
      const v = sumarMeses(new Date('2027-02-01T04:30:00Z'), 1);
      // el día local resultante es 28 de febrero (31 ene + 1 mes)
      expect(v.toISOString()).toBe('2027-03-01T04:30:00.000Z');
    });
  });

  it('venceCupon = 6 meses de calendario', () => {
    expect(venceCupon(new Date('2026-12-12T19:00:00Z')).toISOString()).toBe(
      '2027-06-12T19:00:00.000Z',
    );
    expect(venceCupon(new Date('2026-08-31T19:00:00Z')).toISOString()).toBe(
      '2027-02-28T19:00:00.000Z',
    );
  });

  describe('extensión', () => {
    it('ejemplo: $290, abonó $50, saldo $240 → hay que abonar $120', () => {
      expect(montoParaExtender(240)).toBe(120);
      expect(extiende(119.99, 240, false)).toBe(false);
      expect(extiende(120, 240, false)).toBe(true);
      expect(extiende(240, 240, false)).toBe(true);
    });
    it('redondea hacia arriba a centavos', () => {
      expect(montoParaExtender(100.01)).toBe(50.01);
      expect(montoParaExtender(0.01)).toBe(0.01);
      expect(montoParaExtender(33.33)).toBe(16.67);
      expect(extiende(50, 100.01, false)).toBe(false);
      expect(extiende(50.01, 100.01, false)).toBe(true);
    });
    it('nunca extiende si ya fue extendido', () => {
      expect(extiende(240, 240, true)).toBe(false);
      expect(extiende(1000, 240, true)).toBe(false);
    });
  });

  it('cuenta los días de calendario en hora de Morelia', () => {
    // 23:30 del 10 (Morelia) = 05:30Z del 11
    const ahora = new Date('2026-12-11T05:30:00Z');
    expect(diasRestantes(new Date('2026-12-17T20:00:00Z'), ahora)).toBe(7);
    expect(diasRestantes(new Date('2026-12-10T20:00:00Z'), ahora)).toBe(0);
    expect(diasRestantes(new Date('2026-12-09T20:00:00Z'), ahora)).toBe(-1);
  });

  it('yaVencio solo cuando termina el día local del vencimiento', () => {
    const vence = new Date('2026-12-12T20:00:00Z'); // 14:00 del 12 en Morelia
    expect(yaVencio(vence, new Date('2026-12-12T20:00:01Z'))).toBe(false);
    expect(yaVencio(vence, new Date('2026-12-13T05:59:59Z'))).toBe(false); // 23:59:59
    expect(yaVencio(vence, new Date('2026-12-13T06:00:00Z'))).toBe(true); // 00:00 del 13
    expect(yaVencio(vence, new Date('2026-12-20T18:00:00Z'))).toBe(true);
    expect(yaVencio(vence, new Date('2026-12-01T18:00:00Z'))).toBe(false);
  });

  it('manda 1 semana antes y el día del vencimiento, una vez cada uno', () => {
    expect(etapaPendiente(7, {}, false)).toBe('d7');
    expect(etapaPendiente(6, {}, false)).toBe('d7'); // alcance si ayer no corrió
    expect(etapaPendiente(7, { d7: 'x' }, false)).toBeNull();
    expect(etapaPendiente(0, { d7: 'x' }, false)).toBe('hoy');
    expect(etapaPendiente(0, { hoy: 'x' }, false)).toBeNull();
  });

  it('un apartado extendido omite d7 pero sí recibe hoy', () => {
    expect(etapaPendiente(7, {}, true)).toBeNull();
    expect(etapaPendiente(6, {}, true)).toBeNull();
    expect(etapaPendiente(0, {}, true)).toBe('hoy');
  });

  it('no avisa en días intermedios, a 15 días ni después del vencimiento', () => {
    for (const d of [30, 20, 15, 14, 13, 10, 8, 5, 3, 1, -1, -5]) {
      expect(etapaPendiente(d, {}, false)).toBeNull();
    }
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
