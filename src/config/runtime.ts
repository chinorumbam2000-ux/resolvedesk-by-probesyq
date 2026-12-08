/// <reference types="vite/client" />

/**
 * Which build this is.
 *
 * - The full application (`npm run dev`, `npm run build`): the browser talks
 *   to the ResolveDesk API, which keeps everything in PostgreSQL.
 * - The static recruiter demo (`npm run build:demo`, Vite mode "demo"): no
 *   API, no database and no sign-in. The ticket service is backed by the
 *   in-memory synthetic demo store in src/demo, and a role is chosen instead
 *   of signing in. See docs/recruiter-demo.md.
 *
 * Vite replaces `import.meta.env.MODE` at build time, so code used only by the
 * other build is removed from each bundle. Only a handful of modules check
 * this flag: the ticket service, the router, and the application shell.
 *
 * Choose demo code with a top-level `const x = IS_DEMO ? demo : full` or with
 * `IS_DEMO && <DemoComponent />`. The bundler cannot drop a demo module that is
 * chosen inside an object literal or a function call, and the full
 * application's bundle would then include the synthetic seed data.
 */
export const IS_DEMO: boolean = import.meta.env.MODE === 'demo';
