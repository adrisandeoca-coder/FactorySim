import { simulationInputs } from './simulationInputs';
import type { FactoryModel, SimulationOptions, SimulationResult } from '../types';

/**
 * In-memory simulation result cache.
 *
 * The key is every setting that can change the result (see simulationInputs),
 * so an edited model never gets the result of the old one.
 * Cached entries expire after 30 minutes.
 */

function cacheKey(model: FactoryModel, options: SimulationOptions): string {
  return simulationInputs(model) + JSON.stringify(options);
}

const MAX_CACHE_SIZE = 20;
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

const cache = new Map<string, { result: SimulationResult; timestamp: number }>();

export function getCachedResult(model: FactoryModel, options: SimulationOptions): SimulationResult | null {
  const key = cacheKey(model, options);
  const entry = cache.get(key);
  if (entry) {
    if (Date.now() - entry.timestamp < CACHE_TTL_MS) {
      return entry.result;
    }
    // Expired
    cache.delete(key);
  }
  return null;
}

export function cacheResult(model: FactoryModel, options: SimulationOptions, result: SimulationResult): void {
  const key = cacheKey(model, options);
  // Evict oldest if at capacity — O(n) single-pass instead of O(n log n) sort
  if (cache.size >= MAX_CACHE_SIZE) {
    let oldestKey: string | undefined;
    let oldestTime = Infinity;
    for (const [k, v] of cache) {
      if (v.timestamp < oldestTime) {
        oldestTime = v.timestamp;
        oldestKey = k;
      }
    }
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { result, timestamp: Date.now() });
}

export function clearCache(): void {
  cache.clear();
}

export function getCacheSize(): number {
  return cache.size;
}
