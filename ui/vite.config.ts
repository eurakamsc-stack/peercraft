import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [svelte()],
  // The desktop build sets APP_VERSION (see .github/workflows/desktop.yaml).
  define: { __APP_VERSION__: JSON.stringify(process.env.APP_VERSION ?? "dev") },
});
