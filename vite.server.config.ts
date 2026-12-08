import { defineConfig } from 'vite';

// Bundles the API server for `npm start`: server/start.ts (production mode)
// loads server/index.ts and the shared domain modules it imports from src/.
// Output goes to dist-server/; packages from node_modules stay external and
// are loaded at runtime. In production the server also serves the built
// frontend from dist/.
export default defineConfig({
  publicDir: false,
  build: {
    ssr: 'server/start.ts',
    outDir: 'dist-server',
    emptyOutDir: true,
    target: 'node22',
    sourcemap: true,
    minify: false,
    rollupOptions: {
      // Keep every file at the top of dist-server/, so paths relative to the
      // server code (../dist/ for the frontend) are the same as in development.
      output: { entryFileNames: '[name].js', chunkFileNames: '[name].js' },
    },
  },
});
