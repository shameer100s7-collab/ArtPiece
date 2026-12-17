import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const proxy = {
  "/api": {
    target: "http://localhost:8787",
    changeOrigin: true,
  },
  "/media": {
    target: "http://localhost:8787",
    changeOrigin: true,
  },
};

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy,
  },
  // `vite preview` serves the production build; reuse the API proxy so
  // production-mode QA and Lighthouse audits see a live backend.
  preview: {
    port: 4173,
    proxy,
  },
});
