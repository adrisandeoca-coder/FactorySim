import { describe, it, expect } from 'vitest';
import { templates } from '../components/factory-builder/TemplateSelector';
import { MODEL_LIBRARY } from '../components/factory-builder/3d/model-library/ModelLibraryRegistry';
import { useModelStore } from '../stores/modelStore';

const category = new Map(MODEL_LIBRARY.map((m) => [m.id, m.category as string]));

function load(id: string) {
  useModelStore.getState().loadTemplate(templates.find((t) => t.id === id)!);
  const m = useModelStore.getState().model;
  const all: Record<string, string | undefined> = {};
  for (const n of [...m.stations, ...m.buffers]) all[n.name] = n.libraryModelId;
  for (const n of m.extraNodes) all[(n.data as { name: string }).name] = n.libraryModelId;
  return all;
}

describe('3D machine chosen from the station name', () => {
  it('matches what the station does', () => {
    expect(load('cnc-setup-heavy')).toMatchObject({
      'CNC Grinder': 'grinding-machine', 'Deburr & Wash': 'washer', 'Post-CNC': 'accumulation-conveyor',
    });
    expect(load('automotive-paint-shop')).toMatchObject({
      Pretreatment: 'washer', 'Primer Booth': 'paint-booth', 'Primer Oven': 'oven-furnace',
    });
    expect(load('food-bottling')).toMatchObject({ Rinser: 'washer', Filler: 'packaging-machine', Pasteurizer: 'oven-furnace' });
    expect(load('smt-pcb-line')).toMatchObject({ 'Pick & Place 1': 'pick-and-place-robot', 'Reflow Oven': 'oven-furnace' });
    expect(load('unreliable-bottleneck')['Unreliable Bottleneck']).not.toBe('packaging-machine');
    expect(category.get(load('operator-staffed-line')['CNC Operator']!)).toBe('people');
  });

  it('never puts a building or container where people work, or a machine where parts wait', () => {
    for (const t of templates) {
      useModelStore.getState().loadTemplate(t);
      const m = useModelStore.getState().model;
      for (const s of m.stations) {
        expect(['containers', 'vehicles', 'infrastructure'], `${t.id}: ${s.name}`).not.toContain(category.get(s.libraryModelId!));
      }
      for (const b of m.buffers) {
        expect(['machines', 'processing', 'robots'], `${t.id}: ${b.name}`).not.toContain(category.get(b.libraryModelId!));
      }
      for (const e of m.extraNodes.filter((n) => n.type === 'source' || n.type === 'sink')) {
        expect(e.libraryModelId, t.id).not.toMatch(/shell$/);
      }
    }
  });

  it('keeps a machine the user picked', () => {
    useModelStore.getState().loadTemplate({ ...templates[0], template: {
      ...templates[0].template,
      stations: templates[0].template.stations!.map((s) => ({ ...s, libraryModelId: 'press' })),
    } });
    expect(useModelStore.getState().model.stations.every((s) => s.libraryModelId === 'press')).toBe(true);
  });
});
