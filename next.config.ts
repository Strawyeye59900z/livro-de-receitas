import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Os dados vêm do Supabase direto no navegador (com RLS), então não usamos
  // o modo Cache Components: as páginas são shells leves renderizadas no cliente.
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
