import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { nxViteTsPaths } from '@nx/vite/plugins/nx-tsconfig-paths.plugin';

export default defineConfig(() => ({
  root: import.meta.dirname,
  envDir: '../../',
  cacheDir: '../../node_modules/.vite/client-web',
  resolve: {
    conditions: ['@clm/source', 'import', 'module', 'browser', 'default'],
  },
  server: {
    port: 4200,
    // Windows often resolves localhost → 127.0.0.1; bind all so IPv4 works too
    host: true,
  },
  preview: {
    port: 4200,
    host: true,
  },
  plugins: [nxViteTsPaths(), tailwindcss(), react()],
  build: {
    outDir: '../../dist/apps/client-web',
    emptyOutDir: true,
    reportCompressedSize: true,
    commonjsOptions: {
      transformMixedEsModules: true,
    },
  },
}));
