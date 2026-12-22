/**
 * Browser build start-up: connect the in-page engine, open on the Flow
 * Line template so the first thing a visitor sees is a factory in 3D, and
 * show the engine's loading state (Pyodide takes a few seconds the first
 * time; the browser caches it after that).
 */
import { useEffect, useState } from 'react';
import { engine, installWebBridge, type EngineState } from './webBridge';
import { useModelStore } from '../stores/modelStore';
import { templates } from '../components/factory-builder/TemplateSelector';
import { isPhoneNow } from '../hooks/useIsPhone';

export function bootWeb(): void {
  installWebBridge();
  // Fetch the engine and the 3D view the page opens on side by side
  engine.start();
  void import('../components/factory-builder/3d/Factory3DView').catch(() => undefined);
  document.documentElement.classList.add('factorysim-web');

  const { model, loadTemplate } = useModelStore.getState();
  if (!model.stations?.length) {
    const flowLine = templates.find((t) => t.id === 'flow-line');
    if (flowLine) loadTemplate(flowLine);
  }
}

export function WebEngineBanner() {
  const [state, setState] = useState<EngineState>(engine.state);
  useEffect(() => {
    engine.stateListeners.add(setState);
    return () => { engine.stateListeners.delete(setState); };
  }, []);

  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (state.phase !== 'ready') { setHidden(false); return; }
    const t = setTimeout(() => setHidden(true), 2500);
    return () => clearTimeout(t);
  }, [state.phase]);
  if (hidden) return null;

  const colour = state.phase === 'error' ? '#DC2626' : state.phase === 'ready' ? '#059669' : '#2563EB';
  return (
    <div
      role="status"
      style={{
        position: 'fixed', zIndex: 9999, maxWidth: 420,
        // Phones: under the top bar, clear of the Run bar at the bottom
        ...(isPhoneNow() ? { top: 56, left: 10, right: 10 } : { left: 16, bottom: 34 }),
        background: '#fff', border: `1px solid ${colour}`, borderRadius: 6,
        boxShadow: '0 4px 16px rgba(15,23,42,.15)', padding: '10px 14px',
        font: '13px/1.4 Inter, system-ui, sans-serif', color: '#0f172a',
        display: 'flex', gap: 10, alignItems: 'center',
      }}
    >
      {state.phase === 'loading' && (
        <span style={{ width: 14, height: 14, flexShrink: 0, borderRadius: '50%', border: `2px solid ${colour}`, borderTopColor: 'transparent', animation: 'spin 0.8s linear infinite' }} />
      )}
      <span>
        <b style={{ color: colour }}>{state.message}</b>
        {state.phase === 'loading' && <><br /><span style={{ color: '#64748b' }}>First visit takes about 10–20 s; the 3D view works meanwhile.</span></>}
      </span>
    </div>
  );
}
