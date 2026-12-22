import { useSyncExternalStore } from 'react';
import { useAppStore } from '../../stores/appStore';
import { useModelStore } from '../../stores/modelStore';
import { useSimulationStore } from '../../stores/simulationStore';
import { useLiveSimulationStore } from '../../stores/liveSimulationStore';
import { version as APP_VERSION } from '../../../package.json';
import { useT } from '../../i18n';

type EnginePhase = 'loading' | 'ready' | 'error' | 'absent';
const subscribeEngine = (cb: () => void) => window.factorySim?.engine?.onState(cb) ?? (() => undefined);
const enginePhase = (): EnginePhase =>
  // The desktop bridge has no engine state: if it is there, the engine is
  window.factorySim?.engine?.getState().phase ?? (window.factorySim?.simulation?.runSimulation ? 'ready' : 'absent');

/** Bottom status bar (engineering-desktop style). */
export function StatusBar() {
  const { isSimulating, simulationProgress, simpleMode } = useAppStore();
  const { model } = useModelStore();
  const { scenarios } = useSimulationStore();
  const isReplaying = useLiveSimulationStore((s) => s.isReplaying);
  const t = useT();
  const phase = useSyncExternalStore(subscribeEngine, enginePhase);
  const engineConnected = phase === 'ready';

  const status = isSimulating
    ? t('Simulating… {p}%', { p: Math.round(simulationProgress * 100) })
    : isReplaying ? t('Replaying run') : t('Ready');

  const plural = (n: number, w: string) => t(n === 1 ? `{n} ${w}` : `{n} ${w}s`, { n });

  return (
    <footer className="status-bar" role="status">
      <span className="status-bar-item" style={{ fontWeight: 600 }}>{status}</span>
      <span className="status-bar-item">
        {plural(model.stations.length, 'station')} · {plural(model.buffers.length, 'buffer')} · {plural(model.products.length, 'product')} · {plural(scenarios.length, 'scenario')}
      </span>
      <span style={{ flex: 1 }} />
      <span className="status-bar-item" title={engineConnected ? t('Python simulation engine connected') : t('Simulation engine not connected')}>
        <span className="status-dot" style={{ background: engineConnected ? 'var(--data-green)' : phase === 'loading' ? '#F59E0B' : 'var(--gray-400)', display: 'inline-block', marginRight: 6 }} />
        {engineConnected ? t('Engine ready (SimPy)') : phase === 'loading' ? t('Engine starting…') : t('Engine not connected')}
      </span>
      <span className="status-bar-item">{t('Time unit: seconds')}</span>
      <span className="status-bar-item">{simpleMode ? t('Simple mode') : t('Expert mode')}</span>
      <span className="status-bar-item">FactorySim {APP_VERSION}</span>
    </footer>
  );
}
