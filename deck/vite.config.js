import {defineConfig} from 'vite';
import deck from '@3sln/deck/vite-plugin';

export default defineConfig({
  plugins: [deck()],
  // deck itself is excluded from pre-bundling, so its CommonJS dependency must be included
  // explicitly when dependencies are not hoisted next to it.
  optimizeDeps: {
    include: ['@3sln/deck > highlight.js/lib/core'],
    // deck depends on its own dodo (0.0.x); pre-bundling would hand it ours (0.1.x) and its demos
    // would throw "invalid child". Leave dodo unbundled so each package resolves its own copy.
    exclude: ['@3sln/dodo'],
  },
  // Native file events don't reach Vite on this machine (edits went unnoticed until a restart),
  // so poll. The deck and the library sources are small; 300 ms is cheap.
  server: {watch: {usePolling: true, interval: 300}},
});
