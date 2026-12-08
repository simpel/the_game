// The run verifier (src/server/worker.ts) and its debugging CLI (check.ts) as Node files with their
// dependencies inside: dist-verifier/worker.mjs, dist-verifier/check.mjs.
import { defineConfig } from 'vite';
import { simVersion } from './tools/simVersion';

export default defineConfig({
  publicDir: false,
  define: { __SIM_VERSION__: JSON.stringify(simVersion()) },
  ssr: { noExternal: true, target: 'node' },
  build: {
    ssr: true,
    outDir: 'dist-verifier',
    emptyOutDir: true,
    target: 'node24',
    rollupOptions: {
      input: { worker: 'src/server/worker.ts', check: 'src/server/check.ts' },
      output: { entryFileNames: '[name].mjs', format: 'es' },
    },
  },
});
