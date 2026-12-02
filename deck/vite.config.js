import {defineConfig} from 'vite';
import deck from '@3sln/deck/vite-plugin';

export default defineConfig({
  plugins: [deck()],
  // deck itself is excluded from pre-bundling, so its CommonJS dependency must be included
  // explicitly when dependencies are not hoisted next to it.
  optimizeDeps: {include: ['@3sln/deck > highlight.js/lib/core']},
  // Native file events don't reach Vite on this machine (edits went unnoticed until a restart),
  // so poll. The deck and the library sources are small; 300 ms is cheap.
  server: {watch: {usePolling: true, interval: 300}},
});
