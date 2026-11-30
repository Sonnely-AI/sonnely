import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import vibelang from "vibelang-vite";
import { defineConfig } from "vite";

export default defineConfig({
  root: "src/web",
  publicDir: resolve(import.meta.dirname, "../../public"),
  plugins: [vibelang(), react(), tailwindcss()],
  server: { proxy: { "/api": { target: "http://localhost:3010", ws: true } } },
  build: { outDir: "../../dist/web", emptyOutDir: true },
});
