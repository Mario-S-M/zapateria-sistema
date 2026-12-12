const kBusinessName = 'Zapatería La Prodigiosa';
const kBusinessRFC = 'SAFE810610AV6';
const kBusinessAddr1 = 'Plan de Ayala 700, Centro histórico';
const kBusinessAddr2 = 'de Morelia, 58000 Morelia, Mich.';
const kBusinessWhatsApp = '+1 (978) 788-1580';

/// Apartados: plazo para liquidar y recoger, y abono mínimo que lo extiende un mes.
/// Mismos valores que `zapateria-backend/src/apartado/reglas.ts`.
const kDiasApartado = 30;
const kAbonoMinimoExtension = 50;

const kLogoColorAsset = 'assets/logo/logo_color.png';
const kLogoTicketAsset = 'assets/logo/logo_ticket.png';
const kFondoTicketAsset = 'assets/logo/fondo_papel_picado.png';

const kTicketPolicy = [
  'Política de Garantía y Cambios',
  'No se aceptan devoluciones ni',
  'reembolsos.',
  'Calzado sin uso, sin desgaste',
  'ni daño aparente.',
  'Cambios a discreción del vendedor.',
  'Plazo: 15 días hábiles desde',
  'la fecha de compra.',
  'Solicitudes posteriores quedan',
  'sujetas a criterio del vendedor.',
];

/// Ticket de apartado: no lleva la política de cambios (el calzado aún no se entrega);
/// en su lugar, el plazo para recoger y cómo extenderlo.
const kApartadoPolicy = [
  'Plazo del apartado',
  'Tiene máximo 30 días a partir',
  'de la fecha del apartado para',
  'liquidar y recoger; después',
  'se pierde el apartado.',
  'Un abono mayor a \$50 lo extiende',
  '30 días más desde la fecha del',
  'abono.',
  'Le avisamos por WhatsApp antes',
  'de que venza.',
];
