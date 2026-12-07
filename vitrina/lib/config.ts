export const img = (nombre: string) => `/img/${nombre}`;

export const MODELO = "Karemboo 090";
export const COLORES = ["Café/Beige", "Miel/Caqui", "Negro/Gris"] as const;

/** Tallas de 13 a 21.5, de medio en medio. */
export const TALLAS = Array.from({ length: 18 }, (_, i) => 13 + i * 0.5);

export const precioDe = (talla: number) => (talla <= 14.5 ? 358 : talla <= 17.5 ? 368 : 378);

/**
 * WhatsApp del bot: número propio de la tienda en Twilio (+1 978 788 1580), así que el
 * cliente escribe directo. Con el sandbox de Twilio habría que poner en `unirse` el código
 * «join …» de la cuenta (variable NEXT_PUBLIC_WHATSAPP_CODIGO_SANDBOX) y el número 14155238886.
 */
export const WHATSAPP = {
  numero: process.env.NEXT_PUBLIC_WHATSAPP_NUMERO ?? "19787881580",
  unirse: process.env.NEXT_PUBLIC_WHATSAPP_CODIGO_SANDBOX ?? "",
};

/** La talla y el precio los contesta el bot de WhatsApp: aquí solo se elige la bota. */
export const mensajePedido = (color: string) => `Hola, me interesa la bota ${MODELO} color ${color}`;

export const enlaceWhatsApp = (color: string) =>
  `https://wa.me/${WHATSAPP.numero}?text=${encodeURIComponent(mensajePedido(color))}`;
