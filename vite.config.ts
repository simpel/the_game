import { defineConfig } from 'vite';
import { simVersion } from './tools/simVersion';

export default defineConfig({
  // the game, and the public stats page (how the live tuning moves)
  input: { main: 'index.html', tuning: 'tuning.html' },
  server: { port: 3000, strictPort: true },
  preview: { port: 3000, strictPort: true },
  define: { __SIM_VERSION__: JSON.stringify(simVersion()) },
});
