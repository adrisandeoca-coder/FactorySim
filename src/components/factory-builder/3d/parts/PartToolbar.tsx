import { ArrowDown, ArrowUp, Copy, RotateCcw, RotateCw, Trash2, X } from 'lucide-react';
import * as THREE from 'three';
import { useModelStore } from '../../../../stores/modelStore';
import { t } from '../../../../i18n';
import { builtPart, partById } from './catalog';
import { usePartUi } from './partStore';
import { editPart, type PartAction } from './usePartLayer';

/** Commands for the selected component, at the bottom of the 3D view */
export function PartToolbar() {
  const id = usePartUi((s) => s.selected);
  const part = useModelStore((s) => s.model.layout.parts?.find((p) => p.id === id));
  if (!part) return null;
  const size = builtPart(part.part)?.box.getSize(new THREE.Vector3());
  const m = (v: number) => (v < 1 ? v.toFixed(2) : v.toFixed(1));
  const btn = (action: PartAction, label: string, icon: React.ReactNode) => (
    <button key={action} type="button" title={label} aria-label={label} onClick={() => editPart(part.id, action)}
      className="flex items-center justify-center rounded hover:bg-blue-50 text-slate-700" style={{ width: 36, height: 36 }}>{icon}</button>
  );
  return (
    <div role="toolbar" aria-label={t('Selected component')} className="absolute left-1/2 flex items-center gap-1 bg-white border border-gray-300 rounded shadow-md px-2 py-1"
      style={{ bottom: 14, transform: 'translateX(-50%)', maxWidth: 'calc(100% - 24px)' }}>
      <div className="px-1 min-w-0" style={{ maxWidth: 240 }}>
        <div className="text-sm font-medium text-slate-800 truncate">{partById(part.part)?.name ?? part.part}</div>
        <div className="text-xs text-slate-500 whitespace-nowrap">
          {size && `${m(size.x)} × ${m(size.z)} × ${m(size.y)} m`}{part.h > 0 && ` · ${t('height {h} m', { h: part.h.toFixed(2) })}`}
        </div>
      </div>
      {btn('back90', t('Turn left 90°'), <RotateCcw size={17} />)}
      {btn('turn', t('Turn right 90° (R)'), <RotateCw size={17} />)}
      {btn('up', t('Raise 10 cm (Page Up)'), <ArrowUp size={17} />)}
      {btn('down', t('Lower 10 cm (Page Down)'), <ArrowDown size={17} />)}
      {btn('copy', t('Duplicate (Ctrl+D)'), <Copy size={17} />)}
      {btn('delete', t('Delete'), <Trash2 size={17} />)}
      {btn('none', t('Deselect (Esc)'), <X size={17} />)}
    </div>
  );
}
