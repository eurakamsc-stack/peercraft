import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [svelte()],
  // The website's banned-words list is used as it is (one list for the site and the app).
  resolve: { alias: { "@guardwords": fileURLToPath(new URL("../web/src/guardwords.js", import.meta.url)) } },
  server: { fs: { allow: [".", "../web/src/guardwords.js"] } },
  // The desktop build sets APP_VERSION (see .github/workflows/desktop.yaml).
  define: { __APP_VERSION__: JSON.stringify(process.env.APP_VERSION ?? "dev") },
});
