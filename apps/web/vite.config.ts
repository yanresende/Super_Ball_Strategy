import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const PREVIEW_PORT = Number(process.env.PORT) || 4173;

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: Number(process.env.PORT) || 5173,
    allowedHosts: true,
    proxy: {
      '/api': {
        target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:8787',
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: '0.0.0.0',
    port: PREVIEW_PORT,
    allowedHosts: true,
  },
});
