import type { NextConfig } from "next";

// L'app è quasi tutta dietro login e cambia per ogni utente: niente prerender.
const nextConfig: NextConfig = {
  cacheComponents: false,
};

export default nextConfig;
