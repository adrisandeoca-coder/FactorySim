import { describe, it, expect } from 'vitest';
import { templates } from '../components/factory-builder/TemplateSelector';
import { buildTemplateModel } from '../stores/modelStore';
import { cleanModel, decodeModel, encodeModel, exampleIdOf, LONG_LINK, readLink, shareUrl, WEB_APP_URL } from '../services/shareLink';
import { simulationInputs } from '../services/simulationInputs';
import { cacheResult, getCachedResult } from '../services/resultCache';
import type { FactoryModel, SimulationOptions, SimulationResult } from '../types';

const example = (id: string) => buildTemplateModel(templates.find((t) => t.id === id)!);
const open = (url: string) => { const u = new URL(url); return readLink(u.search, u.hash); };
const asLink = async (m: unknown) => `#m=${await encodeModel(m as FactoryModel)}`;

describe('share links', () => {
  it('opens every example again, unchanged, from both kinds of link', async () => {
    for (const t of templates) {
      const m = buildTemplateModel(t);
      const short = await shareUrl(m);
      expect(short).toBe(`${WEB_APP_URL}?example=${t.id}`);
      expect((await open(short) as { model: FactoryModel }).model, t.id).toEqual(m);
      const full = await decodeModel(await encodeModel(m));
      expect(simulationInputs(full), t.id).toBe(simulationInputs(cleanModel(JSON.parse(JSON.stringify(m)))));
      expect(exampleIdOf(full), t.id).toBe(t.id);
    }
  });

  it('carries edits, and stays short enough to paste', async () => {
    const m = example('pharma-packaging');
    m.stations[0].scrapRate = 0.123;
    m.stations[0].name = 'Füllen ä→ß 日本';
    const url = await shareUrl(m);
    expect(url).toMatch(/#m=[\w-]+$/);
    expect(url.length).toBeLessThan(LONG_LINK);
    const got = (await open(url) as { model: FactoryModel }).model;
    expect(got.stations[0]).toMatchObject({ scrapRate: 0.123, name: 'Füllen ä→ß 日本' });
  });

  it('never carries scripts or the sender\'s model id', async () => {
    const m = { ...example('u-cell'), id: 'mine', scripts: [{ nodeId: 's1', hook: 'onEnter', code: 'x' }], templates: [{ scripts: [1] }] };
    const got = cleanModel(m) as unknown as Record<string, unknown>;
    expect(got.id).toBeUndefined();
    expect(JSON.stringify(got)).not.toContain('scripts');
    expect(JSON.stringify(await decodeModel(await encodeModel(m as unknown as FactoryModel)))).not.toContain('scripts');
  });

  it('explains a link it cannot open', async () => {
    const m = example('u-cell');
    const full = await asLink(m);
    const error = async (hash: string, search = '') => (await readLink(search, hash) as { error: string }).error;
    expect(await error(full.slice(0, 200))).toMatch(/incomplete/);
    expect(await error('#m=%%%')).toMatch(/incomplete/);
    expect(await error('', '?example=nope')).toMatch(/no longer exists/);
    expect(await error(await asLink({ stations: 'x' }))).toMatch(/damaged/);
    expect(await error(await asLink({ ...m, stations: [{ id: 'a', name: 'A' }] }))).toMatch(/damaged/);
    expect(await error(await asLink({ ...m, stations: [m.stations[0], m.stations[0]] }))).toMatch(/damaged/);
    expect(await error(await asLink({}))).toMatch(/empty/);
    expect(await error(await asLink({ name: 'x'.repeat(3_000_000) }))).toMatch(/too large/);
    expect(await readLink('', '#/dashboard')).toBeNull();
  });
});

describe('result cache', () => {
  const options = { duration: 3600 } as SimulationOptions;
  const result = { runId: 'r1' } as SimulationResult;

  it('does not return an old result after any change that matters', () => {
    const m = example('operator-staffed-line');
    cacheResult(m, options, result);
    expect(getCachedResult(m, options)).toBe(result);
    const edit = (fn: (c: FactoryModel) => void) => { const c = structuredClone(m); fn(c); return getCachedResult(c, options); };
    const source = (c: FactoryModel) => c.extraNodes.find((e) => e.type === 'source')!.data as unknown as { arrivalRate: number };
    expect(edit((c) => { source(c).arrivalRate = 5; })).toBeNull();
    expect(edit((c) => { c.stations[0].pmInterval = 1; })).toBeNull();
    expect(edit((c) => { c.stations[0].name = 'New'; })).toBeNull();
    expect(getCachedResult(m, { ...options, startHour: 6 } as SimulationOptions)).toBeNull();
    // Moving a station changes nothing
    expect(edit((c) => { c.stations[0].position = { x: 1, y: 2 }; })).toBe(result);
  });
});
