import React from 'react';
import { useI18n, t } from './i18n';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { Layout } from './components/layout/Layout';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { OnboardingTour } from './components/common/OnboardingTour';
import { KeyboardShortcutsPanel } from './components/common/KeyboardShortcuts';
import { Dashboard } from './components/dashboards/Dashboard';
import { useAppStore } from './stores/appStore';
import { useModelStore } from './stores/modelStore';
import { useLiveSimulationStore } from './stores/liveSimulationStore';
import { LiveSimulationView } from './components/dashboards/LiveSimulationView';

// Only Run & Results loads up front. The other tabs (code editor, charts, 3D
// world…) are several MB and load the first time they are opened.
const FactoryBuilder = React.lazy(() => import('./components/factory-builder/FactoryBuilder').then((m) => ({ default: m.FactoryBuilder })));
const ScenarioManager = React.lazy(() => import('./components/scenarios/ScenarioManager').then((m) => ({ default: m.ScenarioManager })));
const CodeEditor = React.lazy(() => import('./components/code-editor/CodeEditor').then((m) => ({ default: m.CodeEditor })));
const DataSync = React.lazy(() => import('./components/data-sync/DataSync').then((m) => ({ default: m.DataSync })));
const OrderManager = React.lazy(() => import('./components/orders/OrderManager').then((m) => ({ default: m.OrderManager })));
const Settings = React.lazy(() => import('./components/Settings').then((m) => ({ default: m.Settings })));
const ParameterSweep = React.lazy(() => import('./components/sweep/ParameterSweep').then((m) => ({ default: m.ParameterSweep })));
const PluginManager = React.lazy(() => import('./components/plugins/PluginManager').then((m) => ({ default: m.PluginManager })));
const ExperimentManager = React.lazy(() => import('./components/experiment/ExperimentManager').then((m) => ({ default: m.ExperimentManager })));
const HierarchyManager = React.lazy(() => import('./components/hierarchy/HierarchyManager').then((m) => ({ default: m.HierarchyManager })));
const ScenarioViewer = React.lazy(() => import('./components/scenario-viewer/ScenarioViewer').then((m) => ({ default: m.ScenarioViewer })));

// P9 — Standalone popout animation view
function PopoutAnimationView() {
  const progress = useLiveSimulationStore((s) =>
    s.simDuration > 0 ? s.currentTime / s.simDuration : 0
  );
  const simDuration = useLiveSimulationStore((s) => s.simDuration);

  // Set up event stream listeners for popout window
  React.useEffect(() => {
    const cleanupProgress = window.factorySim?.app?.onSimulationProgress?.((prog) => {
      useLiveSimulationStore.getState().updateFromDiagnostics(prog.diagnostics!, prog.currentTime);
    });
    const cleanupEvents = window.factorySim?.app?.onSimulationEvent?.((event) => {
      useLiveSimulationStore.getState().addStreamedEvent(event as any);
    });
    return () => {
      cleanupProgress?.();
      cleanupEvents?.();
    };
  }, []);

  return (
    <div style={{ height: '100vh', background: '#0f172a' }}>
      <LiveSimulationView
        progress={progress}
        elapsedSeconds={0}
        simDuration={simDuration}
      />
    </div>
  );
}

function App() {
  const { isInitialized, initialize, addToast } = useAppStore();
  const navigate = useNavigate();
  const lang = useI18n((st) => st.lang);

  // P9 — Check for popout query param
  const isPopout = React.useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('popout') === 'animation';
  }, []);

  React.useEffect(() => {
    if (!isInitialized) {
      initialize();
    }
  }, [isInitialized, initialize]);

  // Listen for Electron menu actions
  React.useEffect(() => {
    if (isPopout) return; // Skip menu actions in popout
    const win = window as unknown as { factorySim?: { app?: { onMenuAction?: (cb: (action: string, payload?: unknown) => void) => () => void } } };
    if (!win.factorySim?.app?.onMenuAction) return;

    const cleanup = win.factorySim.app.onMenuAction((action, payload) => {
      switch (action) {
        case 'menu:new-model':
          useModelStore.getState().resetModel();
          navigate('/builder');
          addToast({ type: 'info', message: 'New model created' });
          break;
        case 'menu:save-model':
          useModelStore.getState().saveModel().then(() => {
            addToast({ type: 'success', message: 'Model saved' });
          }).catch(() => {
            addToast({ type: 'error', message: 'Failed to save model' });
          });
          break;
        case 'menu:navigate':
          if (typeof payload === 'string') {
            navigate(payload);
          }
          break;
      }
    });

    return cleanup;
  }, [navigate, addToast, isPopout]);

  // P9 — Render standalone animation in popout mode
  if (isPopout) {
    return <PopoutAnimationView />;
  }

  // Changing the language remounts the page tree, so every t() call re-reads it
  return (
    <Layout key={lang}>
      <ErrorBoundary>
        <OnboardingTour />
        <KeyboardShortcutsPanel />
        <React.Suspense fallback={<div role="status" style={{ padding: 32, textAlign: 'center', color: 'var(--t3)' }}>{t('Loading…')}</div>}>
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/builder" element={<FactoryBuilder />} />
          <Route path="/world" element={<ScenarioViewer />} />
          <Route path="/scenarios" element={<ScenarioManager />} />
          <Route path="/orders" element={<OrderManager />} />
          <Route path="/code" element={<CodeEditor />} />
          <Route path="/data" element={<DataSync />} />
          <Route path="/sweep" element={<ParameterSweep />} />
          <Route path="/plugins" element={<PluginManager />} />
          <Route path="/experiments" element={<ExperimentManager />} />
          <Route path="/hierarchy" element={<HierarchyManager />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
        </React.Suspense>
      </ErrorBoundary>
    </Layout>
  );
}

export default App;
