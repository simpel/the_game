import { defineConfig } from 'vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react';
import { nitro } from 'nitro/vite';
import { simVersion } from './tools/simVersion';

// TanStack Start: every screen is a route in src/routes, rendered on the server, then hydrated.
// `pnpm build` writes the Node server to .output/ (run with `pnpm start`).
export default defineConfig({
  server: { port: 3000, strictPort: true },
  preview: { port: 3000, strictPort: true },
  define: { __SIM_VERSION__: JSON.stringify(simVersion()) },
  plugins: [
    tanstackStart(),
    // the Node server in .output/ (node-server preset). /app/: the apps' updates, fetched from their own address
    nitro({ routeRules: { '/app/**': { headers: { 'access-control-allow-origin': '*', 'cache-control': 'no-cache' } } } }),
    viteReact(), // after Start's plugin
  ],
});
