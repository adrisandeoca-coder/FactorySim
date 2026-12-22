import type { FactoryModel } from '../types';

/** Only changes the drawing, never a result */
const LOOKS = new Set(['position', 'libraryModelId', 'rotation', 'color']);

/**
 * Everything in a model that can change a simulation result, as text. Two
 * models with the same text give the same result. It lists what to leave out
 * rather than what to include, so a new model setting counts by default.
 */
export function simulationInputs(model: FactoryModel, withNames = true): string {
  const { id, layout: _layout, name: _name, description: _description, ...inputs } = model;
  return `${withNames ? '' : id ?? ''}|` + JSON.stringify(inputs, (key, value) =>
    (LOOKS.has(key) || (!withNames && key === 'name') ? undefined : value));
}
