// The bundle inside the iOS and Android apps (Capacitor): the same screens and game as files, with no server of its
// own: one page (the shell) that every screen starts from. Server functions call the live site.
// `pnpm build:app` writes it to dist-app/client.
import { defineConfig } from 'vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react';
import { SITE } from './src/app/site';
import { simVersion } from './tools/simVersion';

// the shell is made by running the server's code once: it wants a database address, and never connects to it
process.env.DATABASE_URL = 'postgresql://nobody@localhost/none';
process.env.BETTER_AUTH_SECRET = 'only-for-building-the-shell-page-of-the-app';

// What an Android phone too old for the bundle shows instead (capacitor.config.ts, minWebViewVersion).
const OUTDATED = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Road</title>
<body style="margin:0;height:100vh;display:grid;place-content:center;gap:12px;padding:32px;box-sizing:border-box;text-align:center;background:#efe9df;color:#3a3a40;font:16px/1.45 Roboto,sans-serif">
<b style="font-size:40px">Road</b>Road needs a newer version of Android System WebView. Update it in the Play Store, then open Road again.`;

export default defineConfig({
  define: {
    __SIM_VERSION__: JSON.stringify(simVersion()),
    __APP__: 'true',
    // APP_API_ORIGIN: another server, for trying the app against a local one
    __API_ORIGIN__: JSON.stringify(process.env.APP_API_ORIGIN || SITE),
  },
  build: { outDir: 'dist-app' },
  // the shell is fetched from a preview server: by address, since `localhost` can be IPv6 to one end and IPv4 to the
  // other (it is in the image build)
  preview: { host: '127.0.0.1' },
  plugins: [
    tanstackStart({
      client: { entry: 'client-app' },
      spa: { enabled: true, prerender: { outputPath: '/index' } },
    }),
    viteReact(),
    {
      name: 'outdated-page',
      applyToEnvironment: (env) => env.name === 'client',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'outdated.html', source: OUTDATED });
      },
    },
  ],
});
