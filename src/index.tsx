import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import './styles/index.css';

async function main() {
  // Browser build (npm run build:web): run the engine in the page
  let WebBanner: React.ComponentType | null = null;
  if (import.meta.env.VITE_WEB && !window.factorySim) {
    const web = await import('./web/bootWeb');
    await web.bootWeb();
    WebBanner = web.WebEngineBanner;
  }

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <HashRouter>
        <App />
        {WebBanner && <WebBanner />}
      </HashRouter>
    </React.StrictMode>
  );
}

main();
