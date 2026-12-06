import type { NextConfig } from "next";

// Exportación estática: HTML, CSS y JS sin servidor, que sirve el nginx del sitio en /vitrina/.
// (cacheComponents y partialPrefetching no se pueden usar con output: "export").
const nextConfig: NextConfig = {
  output: "export",
  basePath: "/vitrina",
  trailingSlash: true,
  images: { unoptimized: true },
  cacheComponents: false,
  partialPrefetching: false,
};

export default nextConfig;
