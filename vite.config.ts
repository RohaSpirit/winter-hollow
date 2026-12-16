import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
    },
  },
  plugins: [viteReact(), tailwindcss()],
  build: {
    outDir: "dist",
    minify: "oxc",
    cssMinify: "lightningcss",
  },
});
