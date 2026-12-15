import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: "desktop-offline-fonts",
      transformIndexHtml(html) {
        if (process.env.VITE_DESKTOP !== "true") return html;
        return html
          .replace(/\s*<link rel="preconnect"[^>]*>/g, "")
          .replace(/\s*<link\s+href="https:\/\/fonts\.googleapis\.com[\s\S]*?>/g, "");
      },
    },
  ],
  server: {
    port: 5173,
  },
});
