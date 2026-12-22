import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

const dir = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": dir("./src"), "@shared": dir("./shared") } },
  worker: { format: "es" },
  server: { proxy: { "/api/ws": { target: "ws://localhost:8787", ws: true } } },
  build: { chunkSizeWarningLimit: 1500 },
});
