/**
 * Shape the Python engine's JSON-RPC results for the TypeScript UI.
 * No Node or Electron imports: shared by the desktop IPC handlers and the
 * browser build (src/web/webBridge.ts).
 */
/**
 * Recursively converts all snake_case keys in an object to camelCase.
 * Also maps Python-specific field names to TypeScript conventions:
 *  - utilization "processing" → "busy"
 */
function snakeToCamel(str: string): string {
  return str.replace(/_([a-z0-9])/g, (_, ch) => ch.toUpperCase());
}

// Keys that should be renamed after camelCase conversion
const KEY_ALIASES: Record<string, string> = {
  processing: 'busy',  // station state breakdown: "processing" → "busy"
};

const MAX_TRANSFORM_DEPTH = 50;

export function transformKeys(obj: unknown, depth = 0): unknown {
  if (obj === null || obj === undefined) return obj;
  if (depth > MAX_TRANSFORM_DEPTH) return obj;
  if (Array.isArray(obj)) return obj.map(item => transformKeys(item, depth + 1));
  if (typeof obj === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
      // Preserve internal engine identifiers (e.g., __arrival_s1) —
      // these are entity names used as dictionary keys, not API fields.
      let camelKey = key.startsWith('__') ? key : snakeToCamel(key);
      camelKey = KEY_ALIASES[camelKey] ?? camelKey;
      result[camelKey] = transformKeys(value, depth + 1);
    }
    return result;
  }
  return obj;
}

/**
 * Post-transform fixups for field names / shapes that differ
 * between the Python engine and the TypeScript types.
 */
export function fixPythonResult(result: Record<string, unknown>): void {
  const kpis = result.kpis as Record<string, unknown> | undefined;
  if (!kpis) return;

  // Utilization: rename "processing" → "busy", drop starved/setup
  const utilization = kpis.utilization as Record<string, unknown> | undefined;
  if (utilization) {
    const byStation = utilization.byStation as Record<string, Record<string, number>> | undefined;
    if (byStation) {
      for (const stationId of Object.keys(byStation)) {
        const s = byStation[stationId];
        if (s && 'processing' in s) {
          s.busy = s.processing;
          delete s.processing;
        }
      }
    }
  }

  // WIP timeSeries: rename "level" → "wip"
  const wip = kpis.wip as Record<string, unknown> | undefined;
  if (wip) {
    const timeSeries = wip.timeSeries as Array<Record<string, unknown>> | undefined;
    if (Array.isArray(timeSeries)) {
      for (const entry of timeSeries) {
        if ('level' in entry) {
          entry.wip = entry.level;
          delete entry.level;
        }
      }
    }
  }
}
