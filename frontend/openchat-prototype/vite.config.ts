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
  server: { fs: { allow: ['..'] } },
});
