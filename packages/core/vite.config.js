import {defineConfig} from 'vite';

// Stable names for committed assets (no build step required for the development pages)
export default defineConfig({
  base: './',
  build: {
    cssCodeSplit: false,
    emptyOutDir: false,
    outDir: 'vendor/public/mojo',
    rollupOptions: {
      input: 'assets/main.js',
      output: {assetFileNames: 'mojo[extname]', entryFileNames: 'mojo.js'}
    }
  }
});
