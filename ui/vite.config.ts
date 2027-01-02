import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

// https://vitejs.dev/config/
// VITE_TARGET=web builds the browser version served at /sell/ by web/deploy/sellers.
const web = process.env.VITE_TARGET === "web";
// Browser version: lighter, smaller type (Ozge, Dec 30: the panel's text felt too big and bold).
// Only weights 300-500 are loaded and bold is never faked, so 600/700/800 show as 500; see html.web in index.css.
const webHtml = {
  name: "peercraft-web-html",
  transformIndexHtml: (h: string) =>
    h.replace('<html lang="en">', '<html lang="en" class="web">').replace("wght@400;500;600;800", "wght@300;400;500"),
};
export default defineConfig({
  plugins: web ? [svelte(), webHtml] : [svelte()],
  base: web ? "/sell/" : "./",
  // The desktop app stays one script file.
  build: web ? { outDir: "dist-web" } : { rollupOptions: { output: { inlineDynamicImports: true } } },
  // The website's banned-words list is used as it is (one list for the site and the app).
  resolve: { alias: { "@guardwords": fileURLToPath(new URL("../web/src/guardwords.js", import.meta.url)) } },
  server: { fs: { allow: [".", "../web/src/guardwords.js", "../web/public/brand"] } },
  // The desktop build sets APP_VERSION (see .github/workflows/desktop.yaml).
  define: { __APP_VERSION__: JSON.stringify(process.env.APP_VERSION ?? (web ? "web" : "dev")) },
});
