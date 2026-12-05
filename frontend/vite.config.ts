import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    strictPort: true,
    // The API checks the Origin header against the app's own origin, so the
    // proxy must forward it untouched (no changeOrigin).
    proxy: { '/api': { target: 'http://localhost:3001' } },
  },
  test: {
    // jsdom plus Node's AbortSignal; see the file for why.
    environment: './test/helpers/environment.ts',
    setupFiles: ['./test/helpers/setup.ts'],
    css: false,
    restoreMocks: true,
  },
});
