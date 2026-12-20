/**
 * The FactorySim simulation engine, running in the browser.
 *
 * Loads Pyodide (CPython compiled to WebAssembly) with numpy and scipy,
 * unpacks the factorysim package and SimPy from engine.zip, and serves the
 * same JSON-RPC methods as the desktop app's Python process
 * (python/factorysim/api/server.py). Runs in a worker so a long simulation
 * never freezes the page.
 *
 * Messages in:  { id, method, params }
 * Messages out: { type: 'ready' } | { type: 'status', message }
 *               | { type: 'response', response } | { type: 'notification', notification }
 *               | { type: 'fatal', message }
 */

/// <reference lib="webworker" />
declare const self: DedicatedWorkerGlobalScope & { postEngineMessage?: (json: string) => void };

export const PYODIDE_VERSION = '314.0.8';
const PYODIDE_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

interface PyodideLike {
  loadPackage(names: string[]): Promise<unknown>;
  unpackArchive(buffer: ArrayBuffer, format: string, options?: { extractDir?: string }): void;
  runPython(code: string): unknown;
  globals: { get(name: string): (json: string) => string };
}

let handle: ((json: string) => string) | null = null;
const queue: MessageEvent[] = [];

const status = (message: string) => self.postMessage({ type: 'status', message });

async function boot(): Promise<void> {
  status('Loading Python…');
  const { loadPyodide } = await import(/* @vite-ignore */ `${PYODIDE_URL}pyodide.mjs`);
  const pyodide: PyodideLike = await loadPyodide({ indexURL: PYODIDE_URL });

  status('Loading numpy and scipy…');
  const engineUrl = new URL('engine.zip', self.location.href.replace(/assets\/[^/]*$/, ''));
  const [, engineZip] = await Promise.all([
    pyodide.loadPackage(['numpy', 'scipy']),
    fetch(engineUrl).then((r) => {
      if (!r.ok) throw new Error(`engine.zip: HTTP ${r.status}`);
      return r.arrayBuffer();
    }),
  ]);

  status('Starting the simulation engine…');
  pyodide.unpackArchive(engineZip, 'zip', { extractDir: '/home/pyodide/engine' });

  // Notifications (progress, live events) go straight to the page
  self.postEngineMessage = (json: string) =>
    self.postMessage({ type: 'notification', notification: JSON.parse(json) });

  pyodide.runPython(`
import sys, json
sys.path.insert(0, '/home/pyodide/engine')
import js
from factorysim.api.server import JsonRpcServer

_server = JsonRpcServer()
_server._send_response = lambda r: js.postEngineMessage(json.dumps(r, default=str))

def _handle(request_json):
    return json.dumps(_server.handle_request(request_json), default=str)
`);
  handle = pyodide.globals.get('_handle');
  self.postMessage({ type: 'ready' });
  for (const ev of queue.splice(0)) onRequest(ev);
}

function onRequest(ev: MessageEvent): void {
  if (!handle) {
    queue.push(ev);
    return;
  }
  const { id, method, params } = ev.data as { id: number; method: string; params: unknown };
  const response = JSON.parse(handle(JSON.stringify({ jsonrpc: '2.0', id, method, params })));
  self.postMessage({ type: 'response', response });
}

self.onmessage = onRequest;
boot().catch((err: unknown) => {
  self.postMessage({ type: 'fatal', message: err instanceof Error ? err.message : String(err) });
});
