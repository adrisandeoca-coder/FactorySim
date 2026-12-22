import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  base: './',
  assetsInclude: ['**/*.glb'],
  build: {
    outDir: 'dist/renderer',
    emptyOutDir: true,
    // Machine models travel inside their own JS chunk: the desktop app runs from
    // file://, where a separate .glb could not be fetched
    assetsInlineLimit: (file: string) => (file.endsWith('.glb') ? true : undefined),
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@components': path.resolve(__dirname, './src/components'),
      '@stores': path.resolve(__dirname, './src/stores'),
      '@hooks': path.resolve(__dirname, './src/hooks'),
      '@services': path.resolve(__dirname, './src/services'),
      '@types': path.resolve(__dirname, './src/types'),
    },
  },
  optimizeDeps: {
    // Prevent Vite from bundling Three.js libs into single large minified files
    // which triggers Windows Defender false positives (TR/JS.Prontexi.Z heuristic)
    exclude: ['@react-three/drei'],
  },
  server: {
    port: 3000,
    strictPort: true,
  },
});
