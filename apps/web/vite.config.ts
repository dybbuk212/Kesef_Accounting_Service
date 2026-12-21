import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
// @ts-ignore - tailwind v4 plugin, optional at type level
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@kessef/ma-cgnc": fileURLToPath(new URL("../../packages/ma-cgnc/src/index.ts", import.meta.url)),
      "@kessef/ma-edi": fileURLToPath(new URL("../../packages/ma-edi/src/index.ts", import.meta.url)),
      "@kessef/ledger-engine": fileURLToPath(new URL("../../packages/ledger-engine/src/index.ts", import.meta.url)),
      "@kessef/import-engine": fileURLToPath(new URL("../../packages/import-engine/src/index.ts", import.meta.url)),
    },
  },
  server: {
    host: "0.0.0.0",
    port: 5173,
    allowedHosts: true,
    proxy: {
      "/api": { target: "http://127.0.0.1:8787", changeOrigin: true },
      "/health": { target: "http://127.0.0.1:8787", changeOrigin: true },
    },
  },
});
