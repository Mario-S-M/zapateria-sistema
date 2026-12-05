/** HTML de los correos. Todo dato que venga de fuera pasa por [escapar]. */
export const NEGOCIO = {
  nombre: 'Zapatería La Prodigiosa',
  direccion:
    'Plan de Ayala 700, Centro histórico de Morelia, 58000 Morelia, Mich.',
  politica:
    'No se aceptan devoluciones ni reembolsos. Calzado sin uso, sin desgaste ni daño aparente. Cambios a discreción del vendedor.',
};

export const escapar = (s: string | number | null | undefined) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const pesos = (n: unknown) =>
  `$${Number(n ?? 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const fechaHora = (d: Date) =>
  d.toLocaleString('es-MX', {
    timeZone: 'America/Mexico_City',
    dateStyle: 'medium',
    timeStyle: 'short',
  });

export function marco(titulo: string, cuerpo: string): string {
  return `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#0f2342">
<h2 style="color:#1e56b8;margin-bottom:4px">${escapar(NEGOCIO.nombre)}</h2>
<h3 style="margin-top:0">${escapar(titulo)}</h3>
${cuerpo}
</div>`;
}

export interface Ticket {
  tipo: 'venta' | 'apartado';
  folio: string;
  fecha: Date;
  cliente?: string | null;
  total: number;
  lineas: {
    nombre: string;
    detalle: string;
    cantidad: number;
    subtotal: number;
  }[];
  abonos?: number;
  metodo?: string;
}

export function ticketHtml(t: Ticket): string {
  const filas = t.lineas
    .map(
      (
        l,
      ) => `<tr><td style="padding:6px 0">${escapar(l.cantidad)} × ${escapar(l.nombre)}<br>
<small style="color:#5b6b85">${escapar(l.detalle)}</small></td>
<td style="text-align:right;vertical-align:top">${pesos(l.subtotal)}</td></tr>`,
    )
    .join('');
  const saldo =
    t.abonos === undefined
      ? ''
      : `<p>Abonado: ${pesos(t.abonos)}<br><b>Saldo: ${pesos(t.total - t.abonos)}</b></p>`;
  return marco(
    t.tipo === 'venta' ? 'Ticket de venta' : 'Ticket de apartado',
    `<p>Folio <b>${escapar(t.folio)}</b><br>${escapar(fechaHora(t.fecha))}${t.cliente ? `<br>Cliente: ${escapar(t.cliente)}` : ''}</p>
<table style="width:100%;border-collapse:collapse;border-top:1px solid #d5deec;border-bottom:1px solid #d5deec">${filas}</table>
<p style="font-size:20px;text-align:right"><b>Total: ${pesos(t.total)}</b></p>
${saldo}${t.metodo ? `<p>Pago: ${escapar(t.metodo)}</p>` : ''}
<p style="color:#5b6b85;font-size:12px">${escapar(NEGOCIO.politica)}<br>${escapar(NEGOCIO.direccion)}</p>`,
  );
}

export interface Resumen {
  fecha: string;
  ventas: number;
  total: number;
  tarjeta: number;
  abonos: number;
  delicados: string[];
  accesosFallidos: number;
}

export function resumenHtml(r: Resumen): string {
  const lista = r.delicados.length
    ? `<ul>${r.delicados.map((d) => `<li>${escapar(d)}</li>`).join('')}</ul>`
    : '<p>Ninguno.</p>';
  return marco(
    `Resumen del ${r.fecha}`,
    `<p style="font-size:18px">Ventas: <b>${r.ventas}</b> · Total: <b>${pesos(r.total)}</b></p>
<p>Efectivo: ${pesos(r.total - r.tarjeta)}<br>Tarjeta: ${pesos(r.tarjeta)}<br>Abonos de apartados: ${pesos(r.abonos)}</p>
<h4>Movimientos delicados</h4>${lista}
<p>Intentos de acceso fallidos: ${r.accesosFallidos}</p>`,
  );
}
