import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: fromRoot("./companion"),
  envDir: fromRoot("."),
  plugins: [react()],
  resolve: { alias: { "@": fromRoot("./src") } },
  server: {
    host: "127.0.0.1",
    port: 5174,
    strictPort: true,
    proxy: { "/api/luna/companion": "http://localhost:5173" },
  },
  build: { outDir: fromRoot("./dist-companion"), emptyOutDir: true },
});
