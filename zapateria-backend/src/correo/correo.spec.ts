import { resumenHtml, ticketHtml } from './plantillas';
import { delicados, momentoMexico, rangoDelDia } from './resumen';

describe('correos', () => {
  it('el ticket calcula el saldo y no deja pasar HTML', () => {
    const html = ticketHtml({
      tipo: 'apartado',
      folio: 'A-1',
      fecha: new Date(),
      cliente: '<script>x</script>',
      total: 500,
      abonos: 200,
      lineas: [
        { nombre: 'Bota', detalle: 'Talla 24', cantidad: 1, subtotal: 500 },
      ],
    });
    expect(html).not.toContain('<script>');
    expect(html).toContain('Saldo: $300.00');
  });

  it('usa el día de México', () => {
    expect(momentoMexico(new Date('2026-12-05T03:30:00Z'))).toEqual({
      fecha: '2026-12-04',
      hora: 21,
    });
    expect(rangoDelDia('2026-12-04')[0].toISOString()).toBe(
      '2026-12-04T06:00:00.000Z',
    );
  });

  it('resalta borrados y cambios de precio, no lo cotidiano ni lo fallido', () => {
    const base = {
      fecha: new Date(),
      dispositivoNombre: 'Caja',
      ok: true,
      antes: null,
      despues: null,
    };
    const r = delicados([
      { ...base, accion: 'crear', recurso: 'venta', resumen: 'crear · venta' },
      {
        ...base,
        accion: 'eliminar',
        recurso: 'zapato',
        resumen: 'eliminar · zapato: Bota',
      },
      {
        ...base,
        accion: 'editar',
        recurso: 'zapato',
        resumen: 'editar · zapato',
        antes: { precioPublico: '100.00' },
        despues: { precioPublico: 120 },
      },
      {
        ...base,
        accion: 'editar',
        recurso: 'zapato',
        resumen: 'sin cambio',
        antes: { precioPublico: '100.00' },
        despues: { precioPublico: 100 },
      },
      {
        ...base,
        ok: false,
        accion: 'eliminar',
        recurso: 'venta',
        resumen: 'falló',
      },
    ]);
    expect(r).toHaveLength(2);
    expect(r[1]).toContain('$100.00 → $120.00');
    expect(
      resumenHtml({
        fecha: 'x',
        ventas: 0,
        total: 0,
        tarjeta: 0,
        abonos: 0,
        delicados: [],
        accesosFallidos: 0,
      }),
    ).toContain('Ninguno');
  });
});
