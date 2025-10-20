import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      devOptions: {
        enabled: false
      },
      selfDestroying: true,
      manifest: {
        name: "QuizBuilderPro.ai",
        short_name: "QuizBuilderPro",
        start_url: "/",
        display: "standalone",
        theme_color: "#0ea5e9",
        background_color: "#ffffff",
        icons: [
          {
            src: "/pwa-192x192.png",
            sizes: "192x192",
            type: "image/png"
          },
          {
            src: "/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png"
          }
        ]
      },
      workbox: {
        navigateFallback: "/index.html"
      }
    })
  ],
  server: {
    port: 3000,
    host: true,
    allowedHosts: true,
    headers: {
      "Cache-Control": "no-store"
    }
  }
});
