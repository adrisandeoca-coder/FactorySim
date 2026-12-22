import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { BrandMark } from './Header';
import { ToastContainer } from '../common/Toast';
import { useModelStore } from '../../stores/modelStore';

const DESKTOP_RELEASES = 'https://github.com/adrisandeoca-coder/FactorySim/releases/latest';

/**
 * Phone layout: a slim top bar and the Run & Results page only. The
 * builder, ribbon and status bar need a mouse and a wide screen, so phones
 * get the part that works with a thumb: watch the line in 3D, run it, read
 * the results. Building models stays on desktop.
 */
export function PhoneShell({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const modelName = useModelStore((s) => s.model.name);
  if (location.pathname !== '/dashboard') return <Navigate to="/dashboard" replace />;

  return (
    <div className="phone-shell" style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', background: 'var(--page-bg)' }}>
      <header style={{
        position: 'sticky', top: 0, zIndex: 30, height: 48, flexShrink: 0,
        display: 'flex', alignItems: 'center', gap: 10, padding: '0 14px',
        background: '#fff', borderBottom: '1px solid var(--border)',
      }}>
        <BrandMark size={24} />
        <div style={{ minWidth: 0, flex: 1, lineHeight: 1.15 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--t1)' }}>FactorySim</div>
          <div style={{ fontSize: 12, color: 'var(--t3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{modelName}</div>
        </div>
        <a href={DESKTOP_RELEASES} target="_blank" rel="noreferrer"
          style={{ fontSize: 12, fontWeight: 500, color: 'var(--blue)', textDecoration: 'none', whiteSpace: 'nowrap' }}>
          Desktop app
        </a>
      </header>
      <main style={{ flex: 1, padding: '10px 10px 88px' }}>{children}</main>
      <ToastContainer />
    </div>
  );
}
