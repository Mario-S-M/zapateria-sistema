# Página Karemboo (Next.js, Vercel)

Presentación con efectos de scroll (GSAP + ScrollTrigger) y botón de pedido por WhatsApp.
Se publica en Vercel en https://karemboo.aragorn-system.com (DNS: un CNAME del subdominio).

- Desarrollo: `npm run dev` → http://localhost:3000
- Despliegue: `vercel --prod` desde esta carpeta (proyecto de Vercel con raíz `vitrina`).
- Variables públicas (Vercel → Settings → Environment Variables):
  `NEXT_PUBLIC_WHATSAPP_NUMERO` (número del bot, sin «+»; por defecto el sandbox de Twilio) y
  `NEXT_PUBLIC_WHATSAPP_UNIRSE` (texto «join …» del sandbox; vacío con un número real).
- Imágenes (`public/img`): generadas con Higgsfield a partir de las fotos reales de la
  Karemboo 090 y optimizadas a WebP.
- El bot que responde vive en el backend de la tienda: `/api/whatsapp/webhook`.
