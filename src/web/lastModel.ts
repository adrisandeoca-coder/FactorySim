/**
 * Browser build: remembers the open model, so a refresh or a later visit
 * carries on where the user stopped instead of losing the work.
 */
import type { FactoryModel } from '../types';
import { useModelStore } from '../stores/modelStore';
import { cleanModel, exampleIdOf } from '../services/shareLink';

const KEY = 'factorysim-web-last-model';
const TRIES = 'factorysim-web-last-model-tries';

interface LastModel { model: FactoryModel; edited: boolean }

export function readLastModel(): LastModel | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!saved) return null;
    // Scripts are the user's own here, so they are kept
    const model = { ...cleanModel(saved.model), id: saved.model.id, scripts: saved.model.scripts };
    return { model, edited: !!saved.edited };
  } catch { return null; }
}

/** False when the last two starts with this model never got going (it froze the page). */
export function mayReopen(): boolean {
  try {
    const n = Number(localStorage.getItem(TRIES) || 0);
    localStorage.setItem(TRIES, String(n + 1));
    setTimeout(() => localStorage.removeItem(TRIES), 5000);
    return n < 2;
  } catch { return true; }
}

/** Starts saving. The model that is open now counts as not edited unless told otherwise. */
export function keepLastModel(alreadyEdited: boolean): void {
  let opened = useModelStore.getState().model;
  let edited = alreadyEdited;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const save = () => {
    clearTimeout(timer);
    timer = undefined;
    const { model } = useModelStore.getState();
    if (exampleIdOf(model)) edited = false;
    try { localStorage.setItem(KEY, JSON.stringify({ model, edited })); } catch { /* storage full or off */ }
  };
  save();
  useModelStore.subscribe((s) => {
    if (s.model === opened) return;
    opened = s.model;
    edited = true;
    clearTimeout(timer);
    timer = setTimeout(save, 800);
  });
  window.addEventListener('pagehide', () => { if (timer) save(); });
}
