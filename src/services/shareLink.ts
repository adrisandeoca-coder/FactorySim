/**
 * Links that open a model in the browser app.
 *
 *   …/app/?example=u-cell   a ready-made example
 *   …/app/#m=<data>         a whole model, compressed into the link
 *
 * The model sits after the #, which browsers never send to a server, so
 * sharing uploads nothing. A link can come from anyone, so everything read
 * from it is checked and rebuilt first, and Python scripts are left out.
 */
import type { FactoryModel, Template } from '../types';
import { templates } from '../components/factory-builder/TemplateSelector';
import { buildTemplateModel } from '../stores/modelStore';

export const WEB_APP_URL = 'https://adrisandeoca-coder.github.io/FactorySim/app/';

/** Longer links get cut off by some chat and mail apps */
export const LONG_LINK = 8000;

const MAX_LINK_CHARS = 200_000;
const MAX_JSON_BYTES = 2_000_000;
const MAX_NODES = 500;
const MAX_CONNECTIONS = 2000;

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Key order must not matter when two models are compared */
function stable(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stable);
  if (!isRec(v)) return v;
  return Object.fromEntries(Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => [k, stable(v[k])]));
}
const print = (m: FactoryModel) => {
  const { id: _id, ...rest } = m;
  return JSON.stringify(stable(rest));
};

/** The example this model still is, or null once anything has been edited. */
export function exampleIdOf(model: FactoryModel): string | null {
  const t = templates.find((x: Template) => x.name === model.name);
  return t && print(buildTemplateModel(t)) === print(model) ? t.id : null;
}

/** Copy without Python scripts, wherever they are nested. */
function withoutScripts(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(withoutScripts);
  if (!isRec(v)) return v;
  const out: Rec = {};
  for (const [k, x] of Object.entries(v)) {
    if (k === 'scripts' || k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    out[k] = withoutScripts(x);
  }
  return out;
}

export const hasScripts = (model: FactoryModel): boolean => (model.scripts?.length ?? 0) > 0;

/** Checks a model from outside the app and returns a clean copy. Throws a readable error. */
const MAX_PARTS = 3000;
/** Library components of the 3D view: only well-formed ones, with numbers in range */
function cleanParts(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  const num = (v: unknown, max: number) => (typeof v === 'number' && Math.abs(v) <= max ? v : 0);
  return raw.slice(0, MAX_PARTS).filter(isRec).filter((p) => typeof p.id === 'string' && typeof p.part === 'string')
    .map((p) => ({ id: p.id, part: p.part, x: num(p.x, 5000), z: num(p.z, 5000), h: num(p.h, 100), rot: num(p.rot, 3600) }));
}

export function cleanModel(raw: unknown): FactoryModel {
  if (!isRec(raw)) throw new Error('This link does not contain a model.');
  const src = withoutScripts(raw) as Rec;

  const list = (key: string, max: number): Rec[] => {
    const v = src[key] ?? [];
    if (!Array.isArray(v) || !v.every(isRec)) throw new Error(`The model in this link is damaged (${key}).`);
    if (v.length > max) throw new Error(`The model in this link is too large (${v.length} ${key}).`);
    return v;
  };
  const seen = new Set<string>();
  const checkId = (n: Rec, key: string) => {
    if (typeof n.id !== 'string' || !n.id || seen.has(n.id)) throw new Error(`The model in this link is damaged (${key}).`);
    seen.add(n.id);
  };
  const nodes = (key: string) => list(key, MAX_NODES).map((n) => {
    checkId(n, key);
    const p = isRec(n.position) ? n.position : {};
    const coord = (c: unknown) => (typeof c === 'number' && Math.abs(c) < 1e6 ? c : 0);
    return { ...n, position: { x: coord(p.x), y: coord(p.y) } } as Rec;
  });
  const named = (n: Rec, fallback: string) => ({ ...n, name: String(n.name ?? fallback).slice(0, 200) });

  const stations = nodes('stations').map((s) => {
    if (!isRec(s.cycleTime) || typeof s.cycleTime.type !== 'string' || !isRec(s.cycleTime.parameters)) {
      throw new Error('The model in this link is damaged (cycle time).');
    }
    return named(s, 'Station');
  });
  const buffers = nodes('buffers').map((b) => named(b, 'Buffer'));
  const extraNodes = nodes('extraNodes').map((e) => {
    if (typeof e.type !== 'string') throw new Error('The model in this link is damaged (extraNodes).');
    return { ...e, data: named({ ...(isRec(e.data) ? e.data : {}), id: e.id }, e.type) };
  });
  const connections = list('connections', MAX_CONNECTIONS).filter((c) =>
    typeof c.id === 'string' && seen.has(String(c.source)) && seen.has(String(c.target)));
  if (seen.size === 0) throw new Error('The model in this link is empty.');

  const { id: _id, ...rest } = src;
  return {
    ...rest,
    name: String(src.name ?? 'Shared model').slice(0, 200),
    description: String(src.description ?? '').slice(0, 2000),
    stations, buffers, extraNodes, connections,
    products: list('products', MAX_NODES).map((p) => named(p, 'Product')),
    resources: list('resources', MAX_NODES).map((r) => named(r, 'Resource')),
    orders: list('orders', MAX_CONNECTIONS),
    layout: isRec(src.layout) ? { ...src.layout, ...(src.layout.parts === undefined ? {} : { parts: cleanParts(src.layout.parts) }) } : { width: 1200, height: 800, gridSize: 20 },
  } as unknown as FactoryModel;
}

async function pipe(bytes: Uint8Array, stream: GenericTransformStream, limit = Infinity): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  // A damaged input rejects here and on the reading side; the reader reports it
  writer.write(bytes).then(() => writer.close()).catch(() => undefined);
  const reader = (stream.readable as ReadableStream<Uint8Array>).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) { reader.cancel().catch(() => undefined); throw new Error('The model in this link is too large.'); }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export async function encodeModel(model: FactoryModel): Promise<string> {
  const { id: _id, ...rest } = withoutScripts(model) as Rec;
  const bytes = await pipe(new TextEncoder().encode(JSON.stringify(rest)), new CompressionStream('deflate-raw'));
  let bin = '';
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function decodeModel(data: string): Promise<FactoryModel> {
  if (data.length > MAX_LINK_CHARS) throw new Error('The model in this link is too large.');
  let json: string;
  try {
    const bin = atob(data.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    json = new TextDecoder().decode(await pipe(bytes, new DecompressionStream('deflate-raw'), MAX_JSON_BYTES));
  } catch (e) {
    if (e instanceof Error && e.message.includes('too large')) throw e;
    throw new Error('This link is incomplete. Ask for it again, and copy all of it.');
  }
  let raw: unknown;
  try { raw = JSON.parse(json); } catch { throw new Error('This link is incomplete. Ask for it again, and copy all of it.'); }
  return cleanModel(raw);
}

/** A short link for an unchanged example, otherwise one that holds the model. */
export async function shareUrl(model: FactoryModel, base = WEB_APP_URL): Promise<string> {
  const example = exampleIdOf(model);
  return example ? `${base}?example=${example}` : `${base}#m=${await encodeModel(model)}`;
}

export type OpenedLink = { model: FactoryModel; example?: Template } | { error: string } | null;

/** Reads the page address; null when it is not a link to a model. */
export async function readLink(search: string, hash: string): Promise<OpenedLink> {
  try {
    if (hash.startsWith('#m=')) return { model: await decodeModel(hash.slice(3)) };
    const id = new URLSearchParams(search).get('example');
    if (!id) return null;
    const example = templates.find((t: Template) => t.id === id);
    return example ? { model: buildTemplateModel(example), example } : { error: 'This example no longer exists.' };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'This link could not be opened.' };
  }
}
