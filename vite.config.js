import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        bassstifight: resolve(__dirname, 'bassstifight.html'),
        bassstirace: resolve(__dirname, 'bassstirace.html'),
        bassstflics: resolve(__dirname, 'bassstflics.html'),
      },
    },
  },
  server: {
    port: 5173,
    open: true
  }
});
