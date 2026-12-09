import { useEffect, useRef, useState } from 'react';
import { Dialog } from 'radix-ui';
import { Eye, Maximize2, Monitor, MousePointer2, RotateCw, X } from 'lucide-react';
import type RFB from '@novnc/novnc';
import { apiCall } from '@/api';
import { useI18n } from '@/i18n';
import './WorkspaceDesktop.css';

function DesktopViewer() {
  const { t } = useI18n();
  const screen = useRef<HTMLDivElement>(null);
  const [control, setControl] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');
  const [error, setError] = useState('');

  useEffect(() => {
    let stopped = false;
    let rfb: RFB | undefined;
    setState('connecting');
    setError('');
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      if (!stopped) {
        setState('disconnected');
        setError('desktop.unavailable');
        controller.abort();
        rfb?.disconnect();
      }
    }, 15_000);
    void apiCall('/desktop/sessions', {
      method: 'POST', body: JSON.stringify({ control }), signal: controller.signal,
    }).then(async ({ path }: { path: string }) => {
      const { default: Client } = await import('@novnc/novnc');
      if (stopped || controller.signal.aborted || !screen.current) return;
      const url = new URL(path, window.location.href);
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      rfb = new Client(screen.current, url.toString());
      rfb.viewOnly = !control;
      rfb.scaleViewport = true;
      rfb.resizeSession = false;
      rfb.background = '#181818';
      rfb.addEventListener('connect', () => {
        window.clearTimeout(timeout);
        if (!stopped) setState('connected');
      });
      rfb.addEventListener('disconnect', () => {
        window.clearTimeout(timeout);
        if (!stopped) { setState('disconnected'); setError('desktop.unavailable'); }
      });
    }).catch((reason: unknown) => {
      window.clearTimeout(timeout);
      if (!stopped) {
        setState('disconnected');
        setError(reason instanceof Error && reason.message === 'desktop.busy' ? 'desktop.busy' : 'desktop.unavailable');
      }
    });
    return () => {
      stopped = true;
      controller.abort();
      window.clearTimeout(timeout);
      rfb?.disconnect();
    };
  }, [control, attempt]);

  return (
    <>
      <div className="workspace-desktop-stage">
        <div className="workspace-desktop-screen" ref={screen} aria-label={t('desktop.title')} />
        {state !== 'connected' && <div className="workspace-desktop-status" role={error ? 'alert' : 'status'}>
          <Monitor size={32} aria-hidden="true" />
          <p>{t(error === 'desktop.busy' ? 'desktop.busy' : error ? 'desktop.unavailable' : 'desktop.connecting')}</p>
          {error && <button type="button" onClick={() => { setControl(false); setAttempt((value) => value + 1); }}>
            <RotateCw size={16} />{t('desktop.reconnect')}
          </button>}
        </div>}
      </div>
      <div className="workspace-desktop-toolbar">
        <span role="status">{control && state === 'connected' ? <MousePointer2 size={16} /> : <Eye size={16} />}
          {t(control && state === 'connected' ? 'desktop.controlling' : 'desktop.viewOnly')}</span>
        <button className="workspace-desktop-control" type="button" disabled={state !== 'connected'}
          onClick={() => setControl((value) => !value)}>
          {t(control && state === 'connected' ? 'desktop.release' : 'desktop.takeControl')}
        </button>
        <button type="button" title={t('desktop.fullscreen')} aria-label={t('desktop.fullscreen')}
          onClick={() => { void screen.current?.closest('.workspace-desktop')?.requestFullscreen().catch(() => {}); }}><Maximize2 size={17} /></button>
        <Dialog.Close aria-label={t('common.close')} title={t('common.close')}><X size={19} /></Dialog.Close>
      </div>
    </>
  );
}

export function WorkspaceDesktop() {
  const { t } = useI18n();
  return <Dialog.Root>
    <Dialog.Trigger className="chat-agent-trigger workspace-desktop-trigger" title={t('desktop.title')}>
      <Monitor size={17} aria-hidden="true" /><span>{t('desktop.open')}</span>
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="workspace-desktop-overlay" />
      <Dialog.Content className="workspace-desktop" aria-describedby="desktop-description">
        <Dialog.Title className="sr-only">{t('desktop.title')}</Dialog.Title>
        <Dialog.Description id="desktop-description" className="sr-only">{t('desktop.description')}</Dialog.Description>
        <DesktopViewer />
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
