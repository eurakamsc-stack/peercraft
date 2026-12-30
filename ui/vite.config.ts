import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

// https://vitejs.dev/config/
// VITE_TARGET=web builds the browser version served at /sell/ by web/deploy/sellers.
const web = process.env.VITE_TARGET === "web";
export default defineConfig({
  plugins: [svelte()],
  base: web ? "/sell/" : "./",
  build: web ? { outDir: "dist-web" } : {},
  // The website's banned-words list is used as it is (one list for the site and the app).
  resolve: { alias: { "@guardwords": fileURLToPath(new URL("../web/src/guardwords.js", import.meta.url)) } },
  server: { fs: { allow: [".", "../web/src/guardwords.js"] } },
  // The desktop build sets APP_VERSION (see .github/workflows/desktop.yaml).
  define: { __APP_VERSION__: JSON.stringify(process.env.APP_VERSION ?? (web ? "web" : "dev")) },
});
