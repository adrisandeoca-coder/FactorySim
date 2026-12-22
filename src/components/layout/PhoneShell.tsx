import React, { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { LayoutTemplate, Share2 } from 'lucide-react';
import { BrandMark } from './Header';
import { ToastContainer } from '../common/Toast';
import { ShareDialog } from '../common/ShareDialog';
import { TemplateSelector } from '../factory-builder/TemplateSelector';
import { useModelStore } from '../../stores/modelStore';
import { useSimulationStore } from '../../stores/simulationStore';
import { useT } from '../../i18n';

const DESKTOP_RELEASES = 'https://github.com/adrisandeoca-coder/FactorySim/releases/latest';

/**
 * Phone layout: a slim top bar and the Run & Results page only. The
 * builder, ribbon and status bar need a mouse and a wide screen, so phones
 * get the part that works with a thumb: pick an example, watch the line in
 * 3D, run it, read the results, send it on. Building models stays on desktop.
 */
export function PhoneShell({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const modelName = useModelStore((s) => s.model.name);
  const isRunning = useSimulationStore((s) => s.isRunning);
  const [showExamples, setShowExamples] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const t = useT();
  if (location.pathname !== '/dashboard') return <Navigate to="/dashboard" replace />;

  return (
    <div className="phone-shell" style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', background: 'var(--page-bg)' }}>
      <header style={{
        position: 'sticky', top: 0, zIndex: 30, height: 52, flexShrink: 0,
        display: 'flex', alignItems: 'center', gap: 10, padding: '0 8px 0 14px',
        background: '#fff', borderBottom: '1px solid var(--border)',
      }}>
        <BrandMark size={24} />
        <div style={{ minWidth: 0, flex: 1, lineHeight: 1.15 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--t1)' }}>FactorySim</div>
          <div style={{ fontSize: 12, color: 'var(--t3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{modelName}</div>
        </div>
        <button type="button" className="phone-top-btn" disabled={isRunning} onClick={() => setShowExamples(true)}>
          <LayoutTemplate size={18} aria-hidden />{t('Examples')}
        </button>
        <button type="button" className="phone-top-btn" onClick={() => setShowShare(true)} aria-label={t('Share link')}>
          <Share2 size={18} aria-hidden />
        </button>
      </header>
      <main style={{ flex: 1, padding: '10px 10px 20px' }}>{children}</main>
      <footer style={{ padding: '0 16px 88px', textAlign: 'center', fontSize: 13, color: 'var(--t3)' }}>
        {t('Build your own line on a computer:')}{' '}
        <a href={DESKTOP_RELEASES} target="_blank" rel="noreferrer" style={{ color: 'var(--blue)' }}>{t('Desktop app')}</a>
      </footer>
      <TemplateSelector isOpen={showExamples} onClose={() => setShowExamples(false)} />
      <ShareDialog isOpen={showShare} onClose={() => setShowShare(false)} />
      <ToastContainer />
    </div>
  );
}
