/**
 * Browser build: the same UI, with the simulation engine running in the page
 * (Pyodide in a web worker, see src/web/). Published on GitHub Pages at
 * /FactorySim/app/ next to the landing page.
 *
 *   npm run build:web    → dist/web
 */
import { defineConfig, mergeConfig } from 'vite';
import base from './vite.config';
import pkg from './package.json';

export default mergeConfig(base, defineConfig({
  publicDir: 'web-public', // engine.zip from scripts/build-web-engine.py
  define: {
    'import.meta.env.VITE_WEB': JSON.stringify('1'),
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    outDir: 'dist/web',
    emptyOutDir: true,
  },
  worker: { format: 'es' },
  plugins: [{
    name: 'factorysim-web-html',
    transformIndexHtml(html: string) {
      return html
        // The page starts the engine worker; the worker itself loads Pyodide
        .replace("default-src 'self';", "default-src 'self'; worker-src 'self';")
        .replace('href="/resources/favicon.png"', 'href="./favicon.png"')
        .replace('<title>FactorySim - Digital Twin for Manufacturing</title>',
          '<title>FactorySim in your browser — Digital Twin for Manufacturing</title>');
    },
  }],
}));
