import fs from "node:fs";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

function stampServiceWorkerVersion(): Plugin {
  return {
    name: "stamp-sw-version",
    closeBundle() {
      const distSwPath = path.resolve(import.meta.dirname, "dist/sw.js");
      if (!fs.existsSync(distSwPath)) return;
      const content = fs.readFileSync(distSwPath, "utf8");
      const stamped = content.replace("__BUILD_VERSION__", String(Date.now()));
      fs.writeFileSync(distSwPath, stamped, "utf8");
    },
  };
}

export default defineConfig({
  base: "./",
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
    },
  },
  plugins: [viteReact(), tailwindcss(), stampServiceWorkerVersion()],
  build: {
    outDir: "dist",
    minify: "oxc",
    cssMinify: "lightningcss",
  },
});
