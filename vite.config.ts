import { defineConfig } from 'vitest/config';

// Le jeu est servi en HTTP simple depuis un Raspberry Pi : chemins relatifs,
// aucune ressource externe, aucun en-tête COOP/COEP (pas de SharedArrayBuffer).
export default defineConfig({
  base: './',
  worker: { format: 'es' },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    assetsInlineLimit: 0,
    sourcemap: false,
  },
  server: { host: '0.0.0.0', allowedHosts: true },
  preview: { host: '0.0.0.0', allowedHosts: true },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
