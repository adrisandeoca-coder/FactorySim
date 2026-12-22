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
import { useAppStore } from '../stores/appStore';
import { readLink } from '../services/shareLink';
import { keepLastModel, mayReopen, readLastModel } from './lastModel';

export async function bootWeb(): Promise<void> {
  installWebBridge();
  // Fetch the engine and the 3D view the page opens on side by side
  engine.start();
  void import('../components/factory-builder/3d/Factory3DView').catch(() => undefined);
  document.documentElement.classList.add('factorysim-web');

  // Pasting a model link into an open tab only changes the part after the #
  window.addEventListener('hashchange', () => {
    if (window.location.hash.startsWith('#m=')) window.location.reload();
  });
  await openFirstModel();
}

/** What the page opens on: the model in the link, else the last one, else the Flow Line. */
async function openFirstModel(): Promise<void> {
  const store = useModelStore.getState();
  const { addToast } = useAppStore.getState();
  const link = await readLink(window.location.search, window.location.hash);
  const last = readLastModel();

  if (link) {
    // The link has done its job: a refresh should keep later edits
    window.history.replaceState(null, '', `${window.location.pathname}#/dashboard`);
  }
  if (link && 'model' in link) {
    if (last?.edited) {
      // Never let a link replace the user's own work
      store.setModel(last.model);
      try {
        await useModelStore.getState().saveModel();
        addToast({ type: 'info', message: `Your own model "${last.model.name}" is kept under File, Open`, duration: 20000 });
      } catch { /* storage full or off */ }
    }
    store.setModel(link.model);
    addToast({ type: 'success', message: `Opened "${link.model.name}"` });
    keepLastModel(false);
    return;
  }
  if (link && 'error' in link) addToast({ type: 'error', message: link.error, duration: 30000 });

  if (last && mayReopen()) {
    store.setModel(last.model);
    keepLastModel(last.edited);
    return;
  }
  const flowLine = templates.find((t) => t.id === 'flow-line');
  if (flowLine) store.loadTemplate(flowLine);
  keepLastModel(false);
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
        ...(isPhoneNow() ? { top: 60, left: 10, right: 10 } : { left: 16, bottom: 34 }),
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
