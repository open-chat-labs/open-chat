import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// @openchat/ui is compiled from source (../openchat-ui), as the app does
const ui = (p: string) => fileURLToPath(new URL(`../openchat-ui/${p}`, import.meta.url));

export default defineConfig({
  plugins: [svelte()],
  resolve: {
    dedupe: ['svelte'],
    alias: [
      { find: /^@openchat\/ui$/, replacement: ui('src/lib/index.ts') },
      { find: /^@openchat\/ui\/(.*)$/, replacement: ui('$1') },
    ],
  },
  // a port of its own, clear of other Vite apps on the usual 5173
  server: { port: 6173, strictPort: true, fs: { allow: ['..'] } },
  preview: { port: 6174, strictPort: true },
});
