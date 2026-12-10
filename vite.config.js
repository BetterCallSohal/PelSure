import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import fs from "fs";

const host = process.env.TAURI_DEV_HOST;

const localVaultPath = path.resolve(__dirname, "./src/packages/pelsure-ai-plugin");
const externalVaultPath = "D:/pelsure-private-ai-vault/pelsure-ai-plugin";
const stubPath = path.resolve(__dirname, "./src/plugins/emptyAiStub.js");

export default defineConfig(async ({ command, mode }) => {
  const actualVaultPath = fs.existsSync(localVaultPath)
    ? localVaultPath
    : fs.existsSync(externalVaultPath)
    ? externalVaultPath
    : null;
  const hasVault = Boolean(actualVaultPath);
  return {
  plugins: [
    react(),
    tailwindcss(),
  ],
  resolve: {
    preserveSymlinks: true,
    alias: [
      {
        find: /^(\.\.\/)+packages\/pelsure-ai-plugin\/doc-intel\/resolvers$/,
        replacement: hasVault
          ? path.resolve(actualVaultPath, "doc-intel/resolvers.ts")
          : stubPath,
      },
      {
        find: /^(\.\.\/)+packages\/pelsure-ai-plugin(.*)$/,
        replacement: hasVault
          ? `${actualVaultPath}$2`
          : stubPath,
      },
      {
        find: "@",
        replacement: path.resolve(__dirname, "./src"),
      },
    ],
  },
  clearScreen: false,
  server: {
    port: 1425,
    strictPort: true,
    host: host || "127.0.0.1",
    hmr: host ? { protocol: "ws", host, port: 1426 } : undefined,
    fs: {
      allow: [
        path.resolve(__dirname),
        "D:/pelsure-private-ai-vault",
        "D:/brokeros-private-ai-vault",
      ],
    },
    watch: { ignored: ["**/src-tauri/**"] },
    proxy: {
      "/api-proxy/nhtsa": {
        target: "https://vpic.nhtsa.dot.gov",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api-proxy\/nhtsa/, ""),
      },
      "/api-proxy/census": {
        target: "https://geocoding.geo.census.gov",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api-proxy\/census/, ""),
      },
      "/api-proxy/nppes": {
        target: "https://npiregistry.cms.hhs.gov",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api-proxy\/nppes/, ""),
      },
      "/api-proxy/usgs": {
        target: "https://epqs.nationalmap.gov",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api-proxy\/usgs/, ""),
      },
      "/api-proxy/sec-www": {
        target: "https://www.sec.gov",
        changeOrigin: true,
        headers: {
          "User-Agent": "PelSure/2.4.0 (compliance@pelsure.internal)",
        },
        rewrite: (p) => p.replace(/^\/api-proxy\/sec-www/, ""),
      },
      "/api-proxy/sec": {
        target: "https://data.sec.gov",
        changeOrigin: true,
        headers: {
          "User-Agent": "PelSure/2.4.0 (compliance@pelsure.internal)",
        },
        rewrite: (p) => p.replace(/^\/api-proxy\/sec/, ""),
      },
    },
  },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            if (id.includes("pdfjs-dist") || id.includes("jspdf") || id.includes("html2canvas")) {
              return "vendor-pdf";
            }
            if (id.includes("xlsx") || id.includes("papaparse") || id.includes("csv-parse")) {
              return "vendor-sheets";
            }
            if (id.includes("tesseract.js")) {
              return "vendor-ocr";
            }
            if (id.includes("@phosphor-icons")) {
              return "vendor-phosphor";
            }
            if (id.includes("lucide-react")) {
              return "vendor-lucide";
            }
            if (id.includes("drizzle-orm") || id.includes("zod")) {
              return "vendor-data";
            }
          }
        },
      },
    },
  },
};
});