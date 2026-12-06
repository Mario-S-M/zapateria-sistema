# Vitrina Karemboo (Next.js)

Página de presentación con efectos de scroll (GSAP + ScrollTrigger) y botón de pedido por
WhatsApp. Se publica en `https://aragorn-system.com/vitrina/`.

- Exportación estática (`output: "export"`, `basePath: "/vitrina"`): no necesita servidor.
  `scripts/deploy-pi.sh` la compila y la copia a `build/web/vitrina` antes de armar la imagen
  de nginx, junto con la app de Flutter.
- Desarrollo: `npm run dev` y abrir http://localhost:3000/vitrina/
- Número de WhatsApp: `NEXT_PUBLIC_WHATSAPP_NUMERO` (por defecto el sandbox de Twilio) y,
  para el sandbox, `NEXT_PUBLIC_WHATSAPP_UNIRSE` con el texto «join …».
- Imágenes (`public/img`): generadas con Higgsfield a partir de las fotos reales de la
  Karemboo 090 y optimizadas a WebP.
