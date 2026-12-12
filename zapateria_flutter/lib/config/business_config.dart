const kBusinessName = 'Zapatería La Prodigiosa';
const kBusinessRFC = 'SAFE810610AV6';
const kBusinessAddr1 = 'Plan de Ayala 700, Centro histórico';
const kBusinessAddr2 = 'de Morelia, 58000 Morelia, Mich.';
const kBusinessWhatsApp = '+1 (978) 788-1580';

/// Apartados: extensión de plazo (una sola vez) al abonar el 50% del saldo.
/// Mismos valores que `zapateria-backend/src/apartado/reglas.ts`.
const kExtensionDias = 7;
const kPorcentajeExtension = 0.5;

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
/// en su lugar, el plazo para recoger, cómo extenderlo y qué pasa si vence.
const kApartadoPolicy = [
  'Plazo del apartado',
  'Tiene un mes para liquidar y',
  'recoger su calzado.',
  'Si abona el 50% de lo que falta,',
  'se extiende 1 semana (una sola',
  'vez).',
  'Si vence sin liquidar, el',
  'apartado se cancela y lo abonado',
  'pasa a un cupón válido 6 meses,',
  'que le enviamos por WhatsApp.',
  'Le avisamos por WhatsApp 1',
  'semana antes y el día que vence.',
];
