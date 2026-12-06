export const img = (nombre: string) => `/img/${nombre}`;

export const MODELO = "Karemboo 090";
export const COLORES = ["Café/Beige", "Miel/Caqui", "Negro/Gris"] as const;

/** Tallas de 13 a 21.5, de medio en medio. */
export const TALLAS = Array.from({ length: 18 }, (_, i) => 13 + i * 0.5);

export const precioDe = (talla: number) => (talla <= 14.5 ? 358 : talla <= 17.5 ? 368 : 378);

/**
 * WhatsApp del bot. Con el sandbox de Twilio, `unirse` es el código «join …» de la
 * cuenta: quien lo manda por primera vez queda unido. Con un número real verificado
 * se deja vacío.
 */
export const WHATSAPP = {
  numero: process.env.NEXT_PUBLIC_WHATSAPP_NUMERO ?? "14155238886",
  unirse: process.env.NEXT_PUBLIC_WHATSAPP_UNIRSE ?? "",
};

/** La talla y el precio los contesta el bot de WhatsApp: aquí solo se elige la bota. */
export const mensajePedido = (color: string) => `Hola, me interesa la bota ${MODELO} color ${color}`;

export const enlaceWhatsApp = (color: string) =>
  `https://wa.me/${WHATSAPP.numero}?text=${encodeURIComponent(mensajePedido(color))}`;
