import { useI18n } from '@/i18n';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { ChevronLeft, Plus, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { ChannelSidebar } from '@/components/ChannelSidebar';
import { CreateBotForm } from '@/components/CreateBotForm';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { api, type Channel, type ChannelReadUpdate } from './api';
import './App.css';
import BotsPage from './pages/BotsPage';
import ChannelsPage from './pages/ChannelsPage';
import ChannelChatPage from './pages/ChannelChatPage';
import ModelBindingsPage from './pages/ModelBindingsPage';
import ScheduledJobsPage from './pages/ScheduledJobsPage';

function App() {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const channelVersion = useRef(0);
  const [channels, setChannels] = useState<Channel[]>([]);
  const pendingReadUpdates = useRef(Promise.resolve());
  const updateReadState = useCallback((channelId: string, update: ChannelReadUpdate) => {
    const request = pendingReadUpdates.current.then(async () => {
      const state = await api.channels.updateReadState(channelId, update);
      channelVersion.current++;
      setChannels((current) => current.map((channel) =>
        channel.id === channelId ? { ...channel, ...state } : channel
      ));
    });
    pendingReadUpdates.current = request.catch(() => {});
    return request;
  }, []);
  const markViewed = useCallback((channelId: string, cursor: string | null) =>
    updateReadState(channelId, { unread: false, cursor }), [updateReadState]);
  const [createBotOpen, setCreateBotOpen] = useState(false);
  const [botRevision, setBotRevision] = useState(0);
  const [channelStatus, setChannelStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let active = true;
    let refreshing = false;
    async function pollChannels() {
      if (refreshing) return;
      refreshing = true;
      const version = channelVersion.current;
      try {
        const loadedChannels = await api.channels.list();
        if (!active || channelVersion.current !== version) return;
        setChannels(loadedChannels);
        setChannelStatus('ready');
      } catch {
        if (active) setChannelStatus((status) => status === 'ready' ? status : 'error');
      } finally {
        refreshing = false;
      }
    }

    void pollChannels();
    const interval = window.setInterval(pollChannels, 3000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  function addChannel(channel: Channel) {
    channelVersion.current++;
    setChannels((current) => current.some(({ id }) => id === channel.id)
      ? current.map((item) => item.id === channel.id ? channel : item)
      : [channel, ...current]);
  }

  async function refreshChannels() {
    const version = ++channelVersion.current;
    const loaded = await api.channels.list();
    if (channelVersion.current === version) setChannels(loaded);
  }

  function handleChannelDeleted(channelId: string, deletedBotId: string | null) {
    channelVersion.current++;
    setChannels((current) => current.filter(({ id }) => id !== channelId));
    if (pathname === `/channels/${channelId}`) navigate('/', { replace: true });
    if (deletedBotId) {
      setBotRevision((revision) => revision + 1);
      void refreshChannels().catch(() => {});
    }
  }

  const activeChannel = channels.find(({ id }) => pathname === `/channels/${id}`);

  function handleBotCreated(channel: Channel) {
    addChannel(channel);
    setBotRevision((revision) => revision + 1);
  }

  const settingsPanels = {
    scheduled: <ScheduledJobsPage channels={channels} />,
    channels: <ChannelsPage channels={channels} onChannelCreated={addChannel} botRevision={botRevision} />,
    models: <ModelBindingsPage />,
  };

  return (
    <div className="app-layout" data-mobile-view={pathname === '/' ? 'sidebar' : 'content'}>
        <aside className="channel-sidebar">
          <ChannelSidebar channels={channels} onReadStateChanged={updateReadState} status={channelStatus} onDeleted={handleChannelDeleted} settingsPanels={settingsPanels}
            createBotAction={(
              <Dialog.Root open={createBotOpen} onOpenChange={setCreateBotOpen}>
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Dialog.Trigger asChild>
                        <Button type="button" size="icon" variant="outline" className="size-10 rounded-full" aria-label={t('bots.create')}>
                          <Plus />
                        </Button>
                      </Dialog.Trigger>
                    </TooltipTrigger>
                    <TooltipContent>{t('bots.create')}</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
                <Dialog.Portal>
                  <Dialog.Overlay className="fixed inset-0 z-50 bg-black/65" />
                  <Dialog.Content aria-describedby={undefined} className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-xl">
                    <div className="flex items-center justify-between px-4 py-3">
                      <Dialog.Title className="text-base font-semibold">{t('bots.new')}</Dialog.Title>
                      <Dialog.Close asChild>
                        <Button type="button" variant="outline" size="icon" className="size-10 rounded-full" aria-label={t('common.close')}>
                          <X />
                        </Button>
                      </Dialog.Close>
                    </div>
                    <div className="p-4">
                      <CreateBotForm
                        onCancel={() => setCreateBotOpen(false)}
                        onChannelCreated={(channel) => {
                          handleBotCreated(channel);
                          setCreateBotOpen(false);
                        }}
                      />
                    </div>
                  </Dialog.Content>
                </Dialog.Portal>
              </Dialog.Root>
            )}
            onRenamed={(channel, renamedBot) => {
              addChannel(channel);
              if (renamedBot) setBotRevision((revision) => revision + 1);
            }} />
        </aside>
        <main className="main-content">
          <Link to="/" className="mobile-channel-back"><ChevronLeft aria-hidden="true" />{t('channels.title')}</Link>
          <Routes>
            <Route path="/" element={channels.length === 0 && (
              <p className="empty-chat" role="status">
                {t(channelStatus === 'ready' ? 'channels.emptyCreate'
                  : channelStatus === 'error' ? 'channels.loadError' : 'channels.loading')}
              </p>
            )} />
            <Route path="/bots" element={<BotsPage onChannelCreated={handleBotCreated} onAvatarChanged={refreshChannels} botRevision={botRevision} />} />
            <Route path="/channels" element={settingsPanels.channels} />
            <Route path="/channels/:id" element={<ChannelChatPage key={pathname} sidebarChannel={activeChannel} onChannelChanged={addChannel} onViewed={markViewed} botRevision={botRevision} />} />
            <Route path="/model-bindings" element={settingsPanels.models} />
          </Routes>
        </main>
    </div>
  );
}

export default App;
