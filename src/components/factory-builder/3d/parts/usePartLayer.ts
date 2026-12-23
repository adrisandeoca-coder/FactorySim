import { useCallback, useEffect, useRef } from 'react';
import type * as THREE from 'three';
import { useModelStore, getDefaultExtraNodeData } from '../../../../stores/modelStore';
import type { ExtraNodeData, PlacedPart } from '../../../../types';
import { partById } from './catalog';
import { PartLayer } from './PartLayer';
import { usePartUi } from './partStore';

const NONE: PlacedPart[] = [];
const isTyping = (e: KeyboardEvent) => /^(input|textarea|select)$/i.test((e.target as HTMLElement)?.tagName ?? '') || (e.target as HTMLElement)?.isContentEditable;

/** Adds a machine of the library to the simulated line at a place in the hall */
export function addSimulated(partId: string, x: number, z: number, scale: number) {
  const def = partById(partId)!, m = useModelStore.getState(), { type, model } = def.sim!;
  const used = new Set([...m.model.stations, ...m.model.buffers].map((n) => n.name).concat(m.model.extraNodes.map((n) => (n.data as { name?: string }).name ?? '')));
  const base = def.name.split(':')[0];
  let name = base; // results are kept by name, so two machines never share one
  for (let i = 2; used.has(name); i++) name = `${base} ${i}`;
  const position = { x: Math.round(x / scale), y: Math.round(z / scale) };
  if (type === 'station') m.addStation({ name, position, libraryModelId: model });
  else if (type === 'buffer') m.addBuffer({ name, position, libraryModelId: model });
  else m.addExtraNode(type, { ...getDefaultExtraNodeData(type, ''), id: undefined, name } as Partial<ExtraNodeData>, position);
}

export interface PartHost {
  scene: THREE.Scene; camera: THREE.Camera; renderer: THREE.WebGLRenderer;
  controls: { enabled: boolean; target: THREE.Vector3 };
  nodeGroups: Map<string, THREE.Group>;
}

/**
 * Library components in the 3D view: draws them and, when `editable`, lets
 * the person drop, move, turn and delete them. `onChange` runs after a change
 * has settled. Returns a check for the view's own click handler.
 */
export function usePartLayer(host: () => PartHost | null, scale: number, editable: boolean, onChange: (layer: PartLayer) => void) {
  const parts = useModelStore((s) => s.model.layout.parts) ?? NONE;
  const selected = usePartUi((s) => s.selected);
  const drag = usePartUi((s) => s.drag);
  const place = usePartUi((s) => s.place);
  const layer = useRef<PartLayer | null>(null);
  const busy = useRef(false);
  const changed = useRef(onChange);
  changed.current = onChange;

  useEffect(() => {
    const h = host();
    if (!h) return;
    const l = (layer.current = new PartLayer(h.scene, h.camera, h.renderer.domElement));
    return () => { l.dispose(); layer.current = null; usePartUi.getState().select(null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const l = layer.current;
    if (!l) return;
    l.sync(parts);
    if (usePartUi.getState().selected && !parts.some((p) => p.id === usePartUi.getState().selected)) usePartUi.getState().select(null);
    l.select(usePartUi.getState().selected);
    const t = setTimeout(() => layer.current && changed.current(layer.current), 400);
    return () => clearTimeout(t);
  }, [parts]);

  useEffect(() => { layer.current?.select(selected); if (selected) useModelStore.getState().setSelectedNode(null); }, [selected]);

  const settle = useCallback(() => {
    const l = layer.current, to = l?.drop();
    if (!l || !to) return;
    const at = { x: to.x, z: to.z, h: to.h, rot: to.rot }, store = useModelStore.getState();
    if (to.id) store.updatePart(to.id, at);
    else if (partById(to.part)?.sim) { usePartUi.getState().select(null); addSimulated(to.part, to.x, to.z, scale); }
    else usePartUi.getState().select(store.addPart({ part: to.part, ...at }));
    l.select(usePartUi.getState().selected);
  }, [scale]);

  // From the panel into the view
  const dragging = drag?.part;
  useEffect(() => {
    const l = layer.current;
    if (!l || !dragging || !editable) return;
    l.take(dragging);
    const start = usePartUi.getState().drag!;
    l.move(start.x, start.y);
    const move = (e: PointerEvent) => { e.preventDefault(); l.move(e.clientX, e.clientY, e.altKey); };
    const end = () => { settle(); usePartUi.getState().setDrag(null); };
    const stop = () => { if (l.holding) l.holding.group.visible = false; l.drop(); usePartUi.getState().setDrag(null); };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', stop);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', stop); };
  }, [dragging, editable, settle]);

  // A click in the panel: the middle of the view, next to what is there
  useEffect(() => {
    const l = layer.current, h = host();
    if (!l || !h || !place || !editable) return;
    const def = partById(place.part)!;
    let x = Math.round(h.controls.target.x * 2) / 2;
    const z = Math.round(h.controls.target.z * 2) / 2 + 2.5;
    if (def.sim) { addSimulated(place.part, x, z, scale); return; }
    const store = useModelStore.getState();
    while ((store.model.layout.parts ?? []).some((p) => Math.hypot(p.x - x, p.z - z) < 0.5)) x += 1;
    usePartUi.getState().select(store.addPart({ part: place.part, x, z, h: def.h ?? 0, rot: 0 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place]);

  // Pick up and move what stands in the hall
  useEffect(() => {
    const h = host();
    if (!h || !editable) return;
    const dom = h.renderer.domElement;
    const down = (e: PointerEvent) => {
      const l = layer.current;
      if (!l || e.button !== 0 || l.holding) return;
      const hit = l.pick(e.clientX, e.clientY);
      if (!hit || hit.distance > l.distanceTo([...h.nodeGroups.values()], e.clientX, e.clientY)) return;
      busy.current = true;
      h.controls.enabled = false;
      const x0 = e.clientX, y0 = e.clientY;
      let lifted = false;
      const move = (m: PointerEvent) => {
        if (!lifted && Math.hypot(m.clientX - x0, m.clientY - y0) < 5) return;
        if (!lifted) { lifted = true; usePartUi.getState().select(hit.id); l.lift(hit.id, x0, y0); }
        l.move(m.clientX, m.clientY, m.altKey);
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        h.controls.enabled = true;
        if (lifted) settle(); else usePartUi.getState().select(hit.id);
        setTimeout(() => { busy.current = false; }, 0); // after the click event
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    };
    dom.addEventListener('pointerdown', down, { capture: true });
    return () => dom.removeEventListener('pointerdown', down, { capture: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editable, settle]);

  useEffect(() => {
    if (!editable) return;
    const key = (e: KeyboardEvent) => {
      const l = layer.current;
      if (!l || isTyping(e)) return;
      const k = e.key.toLowerCase(), cmd = e.ctrlKey || e.metaKey;
      if (l.holding) {
        if (k === 'r' && !cmd) { l.turn(e.shiftKey ? 15 : 90); e.preventDefault(); }
        return;
      }
      const id = usePartUi.getState().selected;
      if (!id) return;
      const done = editPart(id, k === 'r' && !cmd ? (e.shiftKey ? 'turn15' : 'turn') : k === 'delete' || k === 'backspace' ? 'delete' : k === 'd' && cmd ? 'copy' : k === 'escape' ? 'none'
        : k === 'pageup' ? 'up' : k === 'pagedown' ? 'down' : k === 'arrowleft' ? 'left' : k === 'arrowright' ? 'right' : k === 'arrowup' ? 'back' : k === 'arrowdown' ? 'front' : undefined);
      if (done) { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener('keydown', key, { capture: true });
    return () => window.removeEventListener('keydown', key, { capture: true });
  }, [editable]);

  /** True when a click belonged to a component, so the view must ignore it */
  return { ownsClick: () => busy.current, taken: () => layer.current?.taken() ?? [] };
}

export type PartAction = 'turn' | 'turn15' | 'back90' | 'delete' | 'copy' | 'none' | 'up' | 'down' | 'left' | 'right' | 'back' | 'front';
/** One command for the selected component; false when there is nothing to do */
export function editPart(id: string, action: PartAction | undefined): boolean {
  const s = useModelStore.getState(), p = s.model.layout.parts?.find((q) => q.id === id), ui = usePartUi.getState();
  if (!p || !action) return false;
  const r = (v: number) => Math.round(v * 1000) / 1000;
  switch (action) {
    case 'turn': s.updatePart(id, { rot: (p.rot + 90) % 360 }); break;
    case 'back90': s.updatePart(id, { rot: (p.rot + 270) % 360 }); break;
    case 'turn15': s.updatePart(id, { rot: (p.rot + 15) % 360 }); break;
    case 'delete': ui.select(null); s.removePart(id); break;
    case 'copy': ui.select(s.addPart({ part: p.part, x: r(p.x + 0.5), z: r(p.z + 0.5), h: p.h, rot: p.rot })); break;
    case 'none': ui.select(null); break;
    case 'up': s.updatePart(id, { h: r(Math.min(30, p.h + 0.1)) }); break;
    case 'down': s.updatePart(id, { h: r(Math.max(0, p.h - 0.1)) }); break;
    case 'left': s.updatePart(id, { x: r(p.x - 0.1) }); break;
    case 'right': s.updatePart(id, { x: r(p.x + 0.1) }); break;
    case 'back': s.updatePart(id, { z: r(p.z - 0.1) }); break;
    case 'front': s.updatePart(id, { z: r(p.z + 0.1) }); break;
  }
  return true;
}
