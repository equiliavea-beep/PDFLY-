import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "tailwindcss";
import autoprefixer from "autoprefixer";
import { resolve } from "path";

const webRoot = resolve(__dirname);
const repoRoot = resolve(webRoot, "../..");

export default defineConfig({
  root: webRoot,
  plugins: [react()],
  resolve: {
    alias: {
      "@": resolve(webRoot, "src"),
      // Source TypeScript unique (packages/shared, entrée navigateur sans `crypto`) :
      // évite toute dépendance à un package.json dans node_modules/@pdfly.
      "@pdfly/shared": resolve(repoRoot, "packages/shared/src/browser.ts"),
    },
  },
  css: {
    postcss: {
      plugins: [tailwindcss({ config: resolve(webRoot, "tailwind.config.cjs") }), autoprefixer()],
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": {
        target: "http://localhost:4000",
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 4173,
    proxy: {
      "/api": { target: "http://localhost:4000", changeOrigin: true },
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: false,
  },
});
