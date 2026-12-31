/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { clientEnvGuard } from "./tooling/client-env-guard.ts";
import { thirdPartyLicenses } from "./tooling/third-party-licenses.ts";

const backend = process.env.CHESSLENS_BACKEND_URL ?? "http://127.0.0.1:8000";
const frontendDir = fileURLToPath(new URL(".", import.meta.url));
const repoRoot = fileURLToPath(new URL("..", import.meta.url));

export default defineConfig({
  // Client variables come only from frontend/.env* with the VITE_ prefix; the backend's .env at the repository
  // root is never exposed. The guard below allows none today and scans the bundle for the backend's secrets.
  envDir: frontendDir,
  envPrefix: "VITE_",
  plugins: [
    react(),
    tailwindcss(),
    clientEnvGuard({ allow: [], secretEnvDirs: [repoRoot] }),
    thirdPartyLicenses({
      // Fonts are imported from CSS and bundler helpers are injected, so neither shows up as a module.
      include: [
        "@fontsource-variable/geologica",
        "@fontsource-variable/literata",
        "@fontsource-variable/jetbrains-mono",
        "vite",
        "rolldown",
      ],
      extras: [
        {
          title: "Chess pieces in /pieces/cburnett/ (separate files, not bundled code)",
          file: "public/pieces/cburnett/LICENSE.md",
        },
      ],
    }),
  ],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    fs: {
      // Vite serves the frontend folder only. A test reads the API contract as raw text
      // (src/i18n/errors.test.ts). Its folder is named so that import stays allowed when Vitest's module cache
      // is warm; without it an edited contract was refused as outside the allow list. A folder, not the file:
      // Vite checks the `?raw` id too, and only a parent folder matches it.
      allow: [frontendDir, `${repoRoot}docs/api/`],
    },
    proxy: {
      "/api": { target: backend, changeOrigin: false },
      "/django-admin": { target: backend, changeOrigin: false },
    },
  },
  preview: { host: "127.0.0.1", port: 4173 },
  build: {
    outDir: "dist",
    sourcemap: false,
    chunkSizeWarningLimit: 700,
  },
  test: {
    environment: "jsdom",
    globals: false,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}", "tooling/**/*.test.ts"],
    css: false,
  },
});
