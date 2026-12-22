import { useEffect, useRef, useState } from 'react';
import { Modal } from './Modal';
import { Button } from './Button';
import { useModelStore } from '../../stores/modelStore';
import { useT } from '../../i18n';
import { hasScripts, LONG_LINK, shareUrl, WEB_APP_URL } from '../../services/shareLink';

/** The browser build links to wherever it is hosted; the desktop app to the public one. */
const linkBase = () => (import.meta.env.VITE_WEB ? window.location.origin + window.location.pathname : WEB_APP_URL);

export function ShareDialog({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const t = useT();
  const model = useModelStore((s) => s.model);
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    let live = true;
    setUrl(''); setFailed(false); setCopied(false);
    shareUrl(model, linkBase()).then((u) => { if (live) setUrl(u); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [isOpen, model]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // No clipboard permission: select the text and use the older command
      field.current?.select();
      if (!document.execCommand('copy')) return;
    }
    setCopied(true);
  };
  const canSend = typeof navigator.share === 'function';
  const note = (text: string) => <p style={{ fontSize: 13, color: 'var(--t2)', margin: '10px 0 0', lineHeight: 1.45 }}>{text}</p>;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t('Share "{name}"', { name: model.name })}>
      <p style={{ fontSize: 14, color: 'var(--t1)', margin: '0 0 12px', lineHeight: 1.45 }}>
        {t('Anyone with this link can open and run their own copy in a browser, with nothing to install.')}
      </p>
      {failed ? (
        <p role="alert" style={{ fontSize: 14, color: 'var(--red)' }}>{t('The link could not be made. Update your browser and try again.')}</p>
      ) : (
        <>
          <input
            ref={field} readOnly value={url} aria-label={t('Link')} placeholder={t('Making the link…')}
            onFocus={(e) => e.target.select()}
            style={{ width: '100%', height: 40, padding: '0 10px', fontSize: 14, border: '1px solid var(--border)', borderRadius: 6, color: 'var(--t1)', background: 'var(--page-bg)' }}
          />
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <Button onClick={copy} disabled={!url} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
              <span aria-live="polite">{copied ? t('Copied') : t('Copy link')}</span>
            </Button>
            {canSend && (
              <Button variant="secondary" disabled={!url} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}
                onClick={() => { void navigator.share({ title: `${model.name} — FactorySim`, url }).catch(() => undefined); }}>
                {t('Send…')}
              </Button>
            )}
          </div>
          {url.includes('#m=') && note(t('The whole model is inside the link and is not uploaded anywhere. Later edits are not included, so share a new link after changes.'))}
          {hasScripts(model) && note(t('Node scripts are left out, because running code from a link is not safe.'))}
          {url.length > LONG_LINK && note(t('This is a large model, so the link is long. Some chat apps cut long links off; email usually works.'))}
        </>
      )}
    </Modal>
  );
}
