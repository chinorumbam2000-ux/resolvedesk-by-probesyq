/**
 * Production entry point (`npm start`, after `npm run build`): runs the API
 * in production mode, which also serves the built frontend from dist/.
 */
process.env.NODE_ENV ??= 'production';
await import('./index');
