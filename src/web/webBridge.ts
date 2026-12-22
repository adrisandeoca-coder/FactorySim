/**
 * Browser stand-in for the desktop app's Electron bridge (window.factorySim).
 *
 * The UI only talks to the engine through window.factorySim; in the web
 * build that object is provided here, backed by engine.worker.ts (the same
 * Python engine, in Pyodide). Features that need the desktop (files on
 * disk, MQTT/OPC UA, run folders) are left out or are no-ops — the UI
 * already guards them with optional chaining.
 */
import { transformKeys, fixPythonResult } from '../../electron/result-transform';

type Listener<T> = (value: T) => void;
interface RpcResponse { id: number; result?: unknown; error?: { message: string; data?: string } }

export type EngineState = { phase: 'loading' | 'ready' | 'error'; message: string };

class BrowserEngine {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  readonly progress = new Set<Listener<unknown>>();
  readonly events = new Set<Listener<unknown>>();
  readonly stateListeners = new Set<Listener<EngineState>>();
  state: EngineState = { phase: 'loading', message: 'Loading simulation engine…' };

  private setState(state: EngineState) {
    this.state = state;
    this.stateListeners.forEach((l) => l(state));
  }

  /** Begins the ~30 MB Python download; safe to call more than once. */
  start() {
    if (this.worker) return;
    this.worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (ev: MessageEvent) => {
      const msg = ev.data;
      if (msg.type === 'status') this.setState({ phase: 'loading', message: msg.message });
      else if (msg.type === 'ready') this.setState({ phase: 'ready', message: 'Simulation engine ready — press Run simulation' });
      else if (msg.type === 'fatal') {
        this.setState({ phase: 'error', message: `The simulation engine could not load: ${msg.message}` });
        this.rejectAll(new Error(this.state.message));
      } else if (msg.type === 'notification') {
        const n = msg.notification as { method: string; params: { event?: unknown } };
        if (n.method === 'progress') this.progress.forEach((l) => l(n.params));
        if (n.method === 'simulation_event') this.events.forEach((l) => l(n.params.event));
      } else if (msg.type === 'response') {
        const r = msg.response as RpcResponse;
        const p = this.pending.get(r.id);
        if (!p) return;
        this.pending.delete(r.id);
        if (r.error) p.reject(new Error(r.error.message));
        else p.resolve(r.result);
      }
    };
    this.worker.onerror = (ev) => {
      this.setState({ phase: 'error', message: `The simulation engine stopped: ${ev.message}` });
      this.rejectAll(new Error(this.state.message));
    };
  }

  private rejectAll(err: Error) {
    for (const p of this.pending.values()) p.reject(err);
    this.pending.clear();
  }

  call<T = unknown>(method: string, params: object): Promise<T> {
    this.start();
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      this.worker!.postMessage({ id, method, params });
    });
  }

  /** A running simulation blocks the worker, so stopping means restarting it. */
  restart() {
    this.worker?.terminate();
    this.worker = null;
    this.rejectAll(new Error('Simulation stopped'));
    this.setState({ phase: 'loading', message: 'Restarting simulation engine…' });
    this.start();
  }
}

export const engine = new BrowserEngine();

const subscribe = <T>(set: Set<Listener<T>>) => (cb: Listener<T>) => {
  set.add(cb);
  return () => set.delete(cb);
};

const shape = (raw: unknown) => {
  const result = transformKeys(raw) as Record<string, unknown>;
  fixPythonResult(result);
  return result;
};

const bridge = {
  /** Browser only: the engine loads after the page, so the UI can ask how far it is */
  engine: {
    getState: () => engine.state,
    onState: (cb: () => void) => subscribe(engine.stateListeners)(cb),
  },
  simulation: {
    runSimulation: async (model: object, options: object) => {
      const result = shape(await engine.call('run_simulation', { model, options }));
      return { runId: (result.runId as string) || crypto.randomUUID(), ...result };
    },
    validateModel: (model: object) => engine.call('validate_model', { model }),
    stopSimulation: async () => engine.restart(),
    getSimulationStatus: (runId: string) => engine.call('get_simulation_status', { run_id: runId }),
    runExperiment: async (model: object, simOptions: object, experimentConfig: object) =>
      transformKeys(await engine.call('run_experiment', { model, sim_options: simOptions, experiment_config: experimentConfig })),
    mlOptimize: async (model: object, simOptions: object, mlConfig: object) =>
      transformKeys(await engine.call('ml_optimize', { model, sim_options: simOptions, ml_config: mlConfig })),
  },
  code: {
    exportModel: (model: object, options?: object) => engine.call<string>('export_to_python', { model, options: options || {} }),
    scriptBuild: (code: string) => engine.call('script_build', { code }),
    scriptRun: (code: string) => engine.call('script_run', { code }),
    scriptFromModel: (model: object) => engine.call<string>('script_from_model', { model }),
  },
  artifacts: {
    // No run folders in the browser; the in-memory run history still works
    saveRunBundle: async () => '',
    listRuns: async () => [],
    openRunFolder: async () => undefined,
    loadRunFrames: async () => [],
    loadRunEventLog: async () => [],
  },
  app: {
    getVersion: async () => __APP_VERSION__,
    getPlatform: () => 'web',
    getUserDataPath: async () => '',
    writeDiag: async () => '',
    onSimulationProgress: subscribe(engine.progress),
    onSimulationEvent: subscribe(engine.events),
    onSyncUpdate: () => () => undefined,
    onMenuAction: () => () => undefined,
  },
};

declare const __APP_VERSION__: string;

export function installWebBridge(): void {
  (window as unknown as { factorySim: unknown }).factorySim = bridge;
}
