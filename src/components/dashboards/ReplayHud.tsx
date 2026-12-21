import { useLiveSimulationStore, REPLAY_SPEEDS } from '../../stores/liveSimulationStore';
import { t } from '../../i18n';

const clock = (sec: number) => {
  const m = Math.floor(sec / 60);
  const d = Math.floor(m / 1440);
  const hm = `${Math.floor((m % 1440) / 60)}h ${String(m % 60).padStart(2, '0')}m`;
  return d > 0 ? `${d}d ${hm}` : hm;
};

const Icon = ({ d }: { d: string }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={d} /></svg>
);

interface ReplayBarProps {
  compact: boolean;
  viewMode: '2d' | '3d';
  onToggleView: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

/** The one replay player: play, restart, a timeline you can drag, speed and view. */
export function ReplayBar({ compact, viewMode, onToggleView, isFullscreen, onToggleFullscreen }: ReplayBarProps) {
  const paused = useLiveSimulationStore((s) => s.replayPaused);
  const time = useLiveSimulationStore((s) => s.replayTime);
  const duration = useLiveSimulationStore((s) => s.replayDuration);
  const speed = useLiveSimulationStore((s) => s.replaySpeed);
  const { seekReplay, setReplayPaused, setReplaySpeed, stopReplay } = useLiveSimulationStore.getState();
  if (duration <= 0) return null;

  const ended = time >= duration;
  const pct = Math.min(100, (time / duration) * 100);
  const playLabel = ended ? t('Play again') : paused ? t('Play') : t('Pause');

  return (
    <div className="replay-bar" role="group" aria-label={t('Replay')}>
      <button
        className="replay-btn is-primary"
        title={playLabel}
        aria-label={playLabel}
        onClick={() => {
          if (ended) seekReplay(0);
          setReplayPaused(ended ? false : !paused);
        }}
      >
        <Icon d={paused || ended ? 'M8 5v14l11-7z' : 'M6 5h4v14H6zM14 5h4v14h-4z'} />
      </button>
      {!compact && (
        <button className="replay-btn" title={t('Restart from beginning')} aria-label={t('Restart from beginning')} onClick={() => seekReplay(0)}>
          <Icon d="M6 6h2v12H6V6zm3.5 6l8.5 6V6l-8.5 6z" />
        </button>
      )}
      <span className="replay-time">{clock(time)}</span>
      <input
        type="range"
        className="replay-scrub"
        aria-label={t('Shift time')}
        aria-valuetext={clock(time)}
        min={0}
        max={duration}
        step={Math.max(1, Math.round(duration / 1000))}
        value={time}
        onChange={(e) => seekReplay(Number(e.target.value))}
        style={{ '--pct': `${pct}%` } as React.CSSProperties}
      />
      <span className="replay-time is-end">{clock(duration)}</span>
      <select className="replay-speed" aria-label={t('Replay speed')} title={t('Replay speed')} value={speed} onChange={(e) => setReplaySpeed(Number(e.target.value))}>
        {REPLAY_SPEEDS.filter((s) => s >= 1).map((s) => <option key={s} value={s}>{s}×</option>)}
      </select>
      {!compact && (
        <>
          <button className="replay-btn is-text" onClick={onToggleView} title={viewMode === '3d' ? t('Switch to 2D view') : t('Switch to 3D view')}>
            {viewMode === '3d' ? '2D' : '3D'}
          </button>
          <button className="replay-btn" onClick={onToggleFullscreen} title={isFullscreen ? t('Exit fullscreen') : t('Fullscreen')} aria-label={isFullscreen ? t('Exit fullscreen') : t('Fullscreen')}>
            <Icon d={isFullscreen ? 'M9 3h2v8H3V9h6V3zm4 0h2v6h6v2h-8V3zM3 13h8v8H9v-6H3v-2zm10 0h8v2h-6v6h-2v-8z' : 'M3 3h7v2H5v5H3V3zm11 0h7v7h-2V5h-5V3zM3 14h2v5h5v2H3v-7zm16 0h2v7h-7v-2h5v-5z'} />
          </button>
          <button className="replay-btn is-text" onClick={stopReplay}>{t('Close replay')}</button>
        </>
      )}
    </div>
  );
}

interface LiveFiguresProps {
  done: number;
  perHour: number;
  inLine: number;
  failed: number;
  busiest: [string, number] | null;
  onFlyTo: () => void;
}

/** What the line has done up to this moment of the replay (final results sit beside it). */
export function LiveFigures({ done, perHour, inLine, failed, busiest, onFlyTo }: LiveFiguresProps) {
  return (
    <div className="live-figures">
      <span><b>{done.toLocaleString()}</b> {t('done')}</span>
      <span><b>{perHour > 0 ? perHour.toFixed(0) : '–'}</b> {t('per hour')}</span>
      <span className="is-optional"><b>{inLine}</b> {t('in the line')}</span>
      {failed > 0 && <span className="is-failed"><b>{failed}</b> {t('stopped')}</span>}
      {busiest && (
        <button onClick={onFlyTo} title={t('Show this station in 3D')}>
          {t('Busiest')}: <b>{busiest[0]}</b> {(busiest[1] * 100).toFixed(0)}%
        </button>
      )}
    </div>
  );
}
