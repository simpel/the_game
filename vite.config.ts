import { defineConfig } from 'vite';
import { simVersion } from './tools/simVersion';

export default defineConfig({
  server: { port: 3000, strictPort: true },
  preview: { port: 3000, strictPort: true },
  define: { __SIM_VERSION__: JSON.stringify(simVersion()) },
});
