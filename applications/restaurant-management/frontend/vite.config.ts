import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Vite loads this config as ESM, where `__dirname` is not defined.
const configDir = path.dirname(fileURLToPath(import.meta.url));

const webEnv = {
  BASE_URL: '/',
  API_URL: process.env.ESENZIAT_API_URL ?? '/api/v1',
  PUBLIC_APP_URL: process.env.ESENZIAT_PUBLIC_APP_URL ?? 'http://localhost:3000',
  BRAND_NAME: 'ESSENZIAT RESTAURANT OS',
  BRAND_COMPANY: 'ESSENZIAT DIGITAL',
  FEATURE_DIGITAL_MENU: process.env.ESENZIAT_FEATURE_DIGITAL_MENU ?? '1',
};

// If a marker file exists (written by the server launcher), use the real dev backend URL.
// Resolved from this config file because the dev script may run with the repo root as cwd.
function readServerUrlMarker() {
  try {
    const marker = path.resolve(configDir, '..', '..', 'run', 'esenziat-url.txt');
    if (!fs.existsSync(marker)) return null;
    const raw = fs.readFileSync(marker, 'utf8').trim();
    if (!raw) return null;
    return raw.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export default defineConfig(({ command }) => {
  // Local development talks to the launcher's dynamic backend; a build stays same-origin
  // unless ESENZIAT_API_URL overrides it.
  const devApiBase = command === 'serve' ? readServerUrlMarker() : null;
  const apiUrl = devApiBase ? `${devApiBase}/api/v1` : webEnv.API_URL;
  const serverUrl = apiUrl.replace(/\/api\/v1.*$/, '');

  // The browser needs the resolved config. Injecting it into the document works identically
  // for `vite dev` and `vite build`, unlike a `define` of a bare identifier.
  const runtimeConfig = JSON.stringify({
    ...webEnv,
    API_URL: apiUrl,
    PUBLIC_APP_URL: webEnv.PUBLIC_APP_URL,
    SERVER_URL: serverUrl,
  });

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'esenziat-web-config',
        transformIndexHtml: () => [
          {
            tag: 'script',
            injectTo: 'head-prepend',
            children: `window.__ESENZIAT_WEB_CONFIG__ = ${runtimeConfig};`,
          },
        ],
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(configDir, 'src'),
      },
    },
    server: {
      // Dynamic port: let the OS pick one.
      port: 0,
      strictPort: false,
      host: true,
      watch: {
        ignored: ['**/dist/**', '**/node_modules/**'],
      },
    },
    build: {
      target: 'es2022',
      outDir: 'dist',
      sourcemap: true,
    },
  };
});
