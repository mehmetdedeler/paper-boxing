import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
const dir = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({ resolve: { alias: { "@": dir("./src"), "@shared": dir("./shared") } }, test: { include: ["tests/**/*.test.ts"] } });
