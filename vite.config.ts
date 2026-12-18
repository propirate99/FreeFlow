import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

function normalizeBasePath(raw?: string): string {
  const defaultBase = process.env.GITHUB_ACTIONS ? "/FreeFlow/" : "/";
  const value = (raw ?? defaultBase).trim();
  if (!value || value === "/") return "/";
  if (value === "." || value === "./") return "./";
  const withLeading = value.startsWith("/") ? value : `/${value}`;
  return withLeading.endsWith("/") ? withLeading : `${withLeading}/`;
}

const base = normalizeBasePath(process.env.VITE_BASE_PATH);

export default defineConfig({
  base,
  plugins: [
    react({
      babel: {
        browserslistConfigFile: false,
        targets: {
          chrome: "87",
          edge: "88",
          firefox: "78",
          safari: "14",
        },
      },
    }),
    tailwindcss(),
    VitePWA({
      base,
      scope: ".",
      registerType: "autoUpdate",
      devOptions: { enabled: true },
      includeAssets: ["icons/icon-192.png", "icons/icon-512.png", "push-sw.js"],
      manifest: {
        name: "FreeFlow — Civic Flow & Dispatch",
        short_name: "FreeFlow",
        description:
          "Live road alerts, camera reporting & smart blockage-free routing (educational prototype)",
        start_url: ".",
        scope: ".",
        display: "standalone",
        orientation: "portrait",
        theme_color: "#0f766e",
        background_color: "#eaf3ff",
        icons: [
          {
            src: "icons/icon-192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any maskable",
          },
          {
            src: "icons/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any maskable",
          },
        ],
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        importScripts: ["./push-sw.js"],
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.hostname.includes("supabase.co") ||
              url.hostname.includes("project-osrm.org") ||
              url.hostname.includes("nominatim.openstreetmap.org"),
            handler: "NetworkOnly",
          },
          {
            urlPattern: ({ url }) =>
              url.hostname.includes("tile.openstreetmap.org") ||
              /\/\d+\/\d+\/\d+\.(png|jpg|webp|pbf)$/.test(url.pathname),
            handler: "CacheFirst",
            options: {
              cacheName: "freeflow-map-tiles",
              expiration: {
                maxEntries: 250,
                maxAgeSeconds: 60 * 60 * 24 * 7,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
    }),
  ],
  build: {
    target: "es2020",
    rollupOptions: {
      output: {
        manualChunks: {
          "vendor-react": ["react", "react-dom", "react-router"],
          "vendor-supabase": ["@supabase/supabase-js"],
          "vendor-maps": ["leaflet", "react-leaflet"],
        },
      },
    },
  },
  css: {
    postcss: {},
  },
  resolve: {
    alias: {
      "@config": path.resolve(__dirname, "config"),
      "@core": path.resolve(__dirname, "src/core"),
      "@ui": path.resolve(__dirname, "src/ui"),
      "@features": path.resolve(__dirname, "src/features"),
      "@services": path.resolve(__dirname, "src/services"),
    },
  },
});
