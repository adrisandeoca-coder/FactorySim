import { useEffect, useMemo, useRef, useState } from 'react';
import { Cog, Search } from 'lucide-react';
import { t } from '../../../../i18n';
import { findParts, PARTS } from './catalog';
import { PART_CATEGORIES, type PartDef } from './Solid';
import { usePartUi } from './partStore';
import { partThumb } from './thumbs';

const PAGE = 60;

function Card({ part }: { part: PartDef }) {
  const box = useRef<HTMLDivElement>(null);
  const from = useRef<{ x: number; y: number; id: number } | null>(null);
  const [src, setSrc] = useState('');
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let on = true;
    const seen = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      seen.disconnect();
      partThumb(part.id).then((url) => { if (on) setSrc(url); }, () => undefined);
    }, { rootMargin: '150px' });
    seen.observe(el);
    return () => { on = false; seen.disconnect(); };
  }, [part.id]);

  const { setDrag, placeInView } = usePartUi.getState();
  return (
    <div ref={box} role="button" tabIndex={0} aria-label={t('Add {name}', { name: part.name })} title={part.name}
      className="flex flex-col bg-white border border-gray-200 rounded hover:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
      // Sideways drags take the part, up and down scrolls the list on touch screens
      style={{ cursor: 'grab', touchAction: 'pan-y', userSelect: 'none', WebkitUserSelect: 'none' }}
      onPointerDown={(e) => { if (e.button === 0) { from.current = { x: e.clientX, y: e.clientY, id: e.pointerId }; e.currentTarget.setPointerCapture(e.pointerId); } }}
      onPointerMove={(e) => {
        const f = from.current;
        if (!f || Math.hypot(e.clientX - f.x, e.clientY - f.y) < 6) return;
        from.current = null;
        e.currentTarget.releasePointerCapture(e.pointerId);
        setDrag({ part: part.id, x: e.clientX, y: e.clientY });
      }}
      onPointerCancel={() => { from.current = null; }}
      onPointerUp={() => { if (from.current) placeInView(part.id); from.current = null; }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); placeInView(part.id); } }}
    >
      <div className="relative w-full overflow-hidden rounded-t" style={{ aspectRatio: '1', background: '#E6EBF1' }}>
        {src && <img src={src} alt="" draggable={false} className="w-full h-full" />}
        {part.sim && <span className="absolute left-1 top-1 flex items-center gap-1 rounded px-1 text-white" style={{ background: '#1F5FAD', fontSize: 11 }}><Cog size={11} />{t('Simulated')}</span>}
      </div>
      <div className="px-1.5 py-1 text-slate-800" style={{ fontSize: 12, lineHeight: 1.25, minHeight: 38 }}>{part.name}</div>
    </div>
  );
}

/** Searchable library of components; drag one into the 3D view or click to add it. */
export default function PartLibraryPanel() {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<string>('line');
  const [shown, setShown] = useState(PAGE);
  // A search looks everywhere unless a category was chosen after typing
  const [everywhere, setEverywhere] = useState(true);
  const scope = query.trim() && everywhere ? 'all' : cat;
  const hits = useMemo(() => findParts(query, scope), [query, scope]);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { setShown(PAGE); list.current?.scrollTo(0, 0); }, [query, scope]);

  return (
    <div className="h-full flex flex-col min-h-0" style={{ background: '#F4F6F8' }}>
      <div className="p-2 space-y-2 border-b border-gray-200">
        <label className="flex items-center gap-2 bg-white border border-gray-300 rounded px-2 focus-within:border-blue-500">
          <Search size={15} className="text-slate-500 shrink-0" />
          <input type="search" value={query} placeholder={t('Search {n} components', { n: PARTS.length })} aria-label={t('Search components')}
            onChange={(e) => { setQuery(e.target.value); setEverywhere(true); }} className="w-full py-1.5 text-sm outline-none bg-transparent" />
        </label>
        <select value={scope} aria-label={t('Category')} onChange={(e) => { if (e.target.value === 'all') setEverywhere(true); setCat(e.target.value); if (e.target.value !== 'all') setEverywhere(false); }}
          className="w-full bg-white border border-gray-300 rounded px-2 py-1.5 text-sm">
          <option value="all">{t('All categories')} ({PARTS.length})</option>
          {PART_CATEGORIES.map(([id, name]) => <option key={id} value={id}>{t(name)} ({PARTS.filter((p) => p.cat === id).length})</option>)}
        </select>
      </div>
      <div ref={list} className="flex-1 min-h-0 overflow-y-auto p-2">
        {hits.length === 0 && <p className="text-sm text-slate-600 px-1 py-4">{t('No component matches. Try a shorter word.')}</p>}
        <div className="grid grid-cols-2 gap-2">{hits.slice(0, shown).map((p) => <Card key={p.id} part={p} />)}</div>
        {hits.length > shown && (
          <button type="button" onClick={() => setShown(shown + PAGE)} className="w-full mt-2 py-2 text-sm bg-white border border-gray-300 rounded hover:border-blue-500">{t('Show {n} more', { n: Math.min(PAGE, hits.length - shown) })}</button>
        )}
      </div>
      <p className="px-3 py-2 text-xs text-slate-600 border-t border-gray-200">
        {t('Drag into the 3D view, R to turn. Only parts marked Simulated change results.')}
      </p>
    </div>
  );
}
