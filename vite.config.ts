import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/**
 * Where GitHub Pages serves the static recruiter demo: the repository's
 * project site, https://<owner>.github.io/resolvedesk-by-probesyq/.
 */
const DEMO_BASE = '/resolvedesk-by-probesyq/';

/**
 * GitHub Pages answers any path it has no file for with 404.html. The demo
 * routes with the URL hash (#/tickets/INC-1001), so a path-style link
 * (/resolvedesk-by-probesyq/tickets/INC-1001) is sent on to its hash form.
 */
function pagesPathFallback(base: string): Plugin {
  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>ResolveDesk by ProbeSyQ</title>
    <script>
      (function () {
        var base = ${JSON.stringify(base)};
        var path = location.pathname.indexOf(base) === 0 ? location.pathname.slice(base.length) : '';
        location.replace(base + (path ? '#/' + path + location.search : ''));
      })();
    </script>
  </head>
  <body>
    <p><a href="${base}">Open ResolveDesk by ProbeSyQ</a></p>
  </body>
</html>
`;
  return {
    name: 'resolvedesk-pages-path-fallback',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '404.html', source: html });
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // The static recruiter demo (`npm run build:demo`): no API, no database, no
  // secrets. See docs/recruiter-demo.md. Every other mode is the full application.
  const demo = mode === 'demo';

  // Server-side settings from .env (never exposed to the browser bundle:
  // only VITE_-prefixed variables are). The demo needs none.
  const env = demo ? {} : loadEnv(mode, process.cwd(), '');
  const apiTarget = env.API_PROXY_TARGET || `http://127.0.0.1:${env.API_PORT || 3001}`;

  return {
    base: demo ? DEMO_BASE : '/',
    plugins: [react(), tailwindcss(), ...(demo ? [pagesPathFallback(DEMO_BASE)] : [])],
    build: {
      outDir: demo ? 'dist-demo' : 'dist',
      rollupOptions: {
        treeshake: {
          // The synthetic seed data and the demo store run nothing on import that
          // the application needs, so the full application's bundle leaves them
          // out entirely (it reads tickets from the API).
          moduleSideEffects: [{ test: /[\\/]src[\\/](data|demo)[\\/]/, sideEffects: false }],
        },
        // The demo's synthetic tickets and guided-incident scenarios are data, not
        // code: a chunk of their own keeps the application chunk small.
        ...(demo
          ? { output: { manualChunks: (id: string) => (/[\\/]src[\\/](data[\\/]tickets|demo[\\/]simulations[\\/]definitions)\.ts$/.test(id) ? 'demo-data' : undefined) } }
          : {}),
      },
    },
    server: demo
      ? {}
      : {
          // In development the browser talks to Vite only; /api is forwarded to the
          // ResolveDesk API (npm run dev:api), so no CORS configuration is needed.
          proxy: { '/api': { target: apiTarget } },
        },
  };
});
