import type { NextConfig } from "next";

// Se publica en Vercel (raíz del dominio): sin basePath ni exportación estática.
// Las imágenes ya vienen en WebP, así que no se pasan por el optimizador.
const nextConfig: NextConfig = {
  images: { unoptimized: true },
  cacheComponents: false,
  partialPrefetching: false,
  async headers() {
    return [
      {
        source: "/img/:archivo*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }],
      },
    ];
  },
};

export default nextConfig;
