import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * The API origin is supplied by the dev orchestrator (scripts/dev.mjs) so ports are never
 * hardcoded. The browser always calls same-origin `/api`, which Vite proxies in development
 * and the Express server serves directly in production.
 */
const apiTarget = process.env.ESSENZIAT_API_TARGET ?? 'http://127.0.0.1:4000';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: false,
        secure: false,
      },
    },
  },
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          charts: ['recharts'],
          motion: ['framer-motion'],
        },
      },
    },
  },
});
