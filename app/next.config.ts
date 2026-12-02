import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pages read a local JSON store at request time, so we use the classic
  // dynamic-rendering model instead of Cache Components.
  cacheComponents: false,
  // Let phones and laptops on the local network open the dev server (e.g. http://192.168.x.x:3000).
  // Next.js blocks non-localhost origins in development by default.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*", "*.local"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
