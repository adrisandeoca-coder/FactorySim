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
        // Shown until the app's own code has loaded; React replaces it
        .replace('<div id="root"></div>', '<div id="root"><div style="min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;background:#e3e8ef;color:#0f172a;font:600 20px system-ui,sans-serif">FactorySim<span style="font-weight:400;font-size:14px;color:#64748b">Loading your factory…</span></div></div>')
        .replace('<title>FactorySim - Digital Twin for Manufacturing</title>',
          '<title>FactorySim in your browser — Digital Twin for Manufacturing</title>');
    },
  }],
}));
