import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Server-side settings from .env (never exposed to the browser bundle:
  // only VITE_-prefixed variables are).
  const env = loadEnv(mode, process.cwd(), '');
  const apiTarget = env.API_PROXY_TARGET || `http://127.0.0.1:${env.API_PORT || 3001}`;

  return {
    plugins: [react(), tailwindcss()],
    server: {
      // In development the browser talks to Vite only; /api is forwarded to the
      // ResolveDesk API (npm run dev:api), so no CORS configuration is needed.
      proxy: { '/api': { target: apiTarget } },
    },
  };
});
