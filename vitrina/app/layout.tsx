import type { Metadata, Viewport } from "next";
import "./globals.css";
import { img } from "@/lib/config";

export const metadata: Metadata = {
  metadataBase: new URL("https://karemboo.aragorn-system.com"),
  title: "Karemboo 090 · Botas infantiles · Zapatería La Prodigiosa",
  description:
    "Botas infantiles Karemboo estilo montaña en tres colores, tallas 13 a 21.5. Zapatería La Prodigiosa, Morelia.",
  openGraph: {
    title: "Karemboo 090 · Botas infantiles",
    description: "Botas infantiles estilo montaña. Pide tu talla y color por WhatsApp.",
    images: [img("bota-cafe.webp")],
    locale: "es_MX",
  },
};

export const viewport: Viewport = {
  themeColor: "#0b0e13",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
