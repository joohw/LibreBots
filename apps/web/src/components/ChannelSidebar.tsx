import { useI18n, translateError } from '@/i18n';
import { useEffect, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { BellDot, Copy, ExternalLink, Pin, SquarePen, Trash2 } from 'lucide-react';
import { closestCenter, DndContext, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors, type CollisionDetection, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ChannelAvatar } from './BotAvatar';
import { SettingsDialog } from './SettingsDialog';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from './ui/alert-dialog';
import { Button } from './ui/button';
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from './ui/context-menu';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { ScrollArea } from './ui/scroll-area';
import { api, type Channel, type ChannelReadUpdate } from '../api';

type Preferences = { pinned?: boolean };
type Panel = { kind: 'rename' | 'delete' | 'copy'; channel: Channel };
const storageKey = 'librebots.channel-preferences';
const orderKey = 'librebots.channel-order';

const sectionCollision: CollisionDetection = (args) => closestCenter({
  ...args,
  droppableContainers: args.droppableContainers.filter((target) =>
    target.data.current?.sortable?.containerId === args.active.data.current?.sortable?.containerId),
});

function readOrder(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(orderKey) ?? '[]');
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function SortableChannel({ id, name, children }: { id: string; name: string; children: ReactNode }) {
  const { t } = useI18n();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li ref={setNodeRef} className="sortable-channel" data-dragging={isDragging || undefined}
      onMouseDown={(event) => listeners?.onMouseDown?.(event)}
      onTouchStart={(event) => listeners?.onTouchStart?.(event)}
      style={{ transform: CSS.Translate.toString(transform && { ...transform, x: 0 }), transition }}>
      {children}
      <button ref={setActivatorNodeRef} type="button" className="channel-sort-keyboard sr-only"
        {...attributes} onKeyDown={(event) => listeners?.onKeyDown?.(event)}
        aria-label={t('channels.reorder', { name })} />
    </li>
  );
}

function readPreferences(): Record<string, Preferences> {
  try {
    const saved: Record<string, Preferences> = JSON.parse(localStorage.getItem(storageKey) || '{}') || {};
    return Object.fromEntries(Object.entries(saved).map(([id, { pinned }]) => [id, { pinned }]));
  } catch {
    return {};
  }
}

export function ChannelSidebar({ channels, onReadStateChanged, status, onRenamed, onDeleted, settingsPanels, createBotAction }: {
  channels: Channel[];
  onReadStateChanged: (id: string, update: ChannelReadUpdate) => Promise<void>;
  status: 'loading' | 'ready' | 'error';
  onRenamed: (channel: Channel, renamedBot: boolean) => void;
  onDeleted: (channelId: string, deletedBotId: string | null) => void;
  createBotAction: ReactNode;
  settingsPanels: ComponentProps<typeof SettingsDialog>['panels'];
}) {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [preferences, setPreferences] = useState(readPreferences);
  const [order, setOrder] = useState(readOrder);
  const ignoreClickUntil = useRef(0);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [panel, setPanel] = useState<Panel | null>(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<{ key: 'channels.renameError' | 'channels.deleteError'; cause: unknown } | null>(null);
  const [saving, setSaving] = useState(false);
  const [readError, setReadError] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(preferences));
    } catch {
      // Preferences remain available in this tab when browser storage is disabled.
    }
  }, [preferences]);

  useEffect(() => {
    try {
      localStorage.setItem(orderKey, JSON.stringify(order));
    } catch {
      // Ordering remains available in this tab when browser storage is disabled.
    }
  }, [order]);

  function update(id: string, changes: Preferences) {
    setPreferences((current) => ({ ...current, [id]: { ...current[id], ...changes } }));
  }

  function openPanel(next: Panel, value = '') {
    setDraft(value);
    setError(null);
    setPanel(next);
  }

  function closePanel(open: boolean) {
    if (!open && !saving) setPanel(null);
  }

  async function copyId(channel: Channel) {
    try {
      await navigator.clipboard.writeText(channel.id);
    } catch {
      openPanel({ kind: 'copy', channel });
    }
  }

  async function saveName(event: FormEvent) {
    event.preventDefault();
    const name = draft.trim();
    if (!name || panel?.kind !== 'rename') return;

    setSaving(true);
    setError(null);
    try {
      const renameBot = Boolean(panel.channel.defaultBotId);
      const renamed = await api.channels.rename(panel.channel.id, name, renameBot);
      onRenamed(renamed, renameBot);
      setPanel(null);
    } catch (failure) {
      setError({ key: 'channels.renameError', cause: failure });
    } finally {
      setSaving(false);
    }
  }

  async function deleteChannel(channel: Channel) {
    setSaving(true);
    setError(null);
    try {
      const { deletedBotId } = await api.channels.delete(channel.id);
      setPreferences((current) => {
        const next = { ...current };
        delete next[channel.id];
        return next;
      });
      onDeleted(channel.id, deletedBotId);
      setPanel(null);
    } catch (failure) {
      setError({ key: 'channels.deleteError', cause: failure });
    } finally {
      setSaving(false);
    }
  }

  const pinned: Channel[] = [];
  const unpinned: Channel[] = [];
  const ranks = new Map(order.map((id, index) => [id, index]));
  const orderedChannels = [...channels].sort((a, b) =>
    (ranks.get(a.id) ?? order.length) - (ranks.get(b.id) ?? order.length));
  for (const channel of orderedChannels) {
    const section = preferences[channel.id]?.pinned ? pinned : unpinned;
    section.push(channel);
  }

  const defaultChannelId = (pinned[0] ?? unpinned[0])?.id;
  useEffect(() => {
    if (pathname !== '/' || !defaultChannelId) return;
    const wideScreen = window.matchMedia('(width > 640px)');
    const openDefaultChannel = () => {
      if (wideScreen.matches) navigate(`/channels/${defaultChannelId}`, { replace: true });
    };
    openDefaultChannel();
    wideScreen.addEventListener('change', openDefaultChannel);
    return () => wideScreen.removeEventListener('change', openDefaultChannel);
  }, [defaultChannelId, navigate, pathname]);

  function reorderChannels({ active, over, activatorEvent }: DragEndEvent) {
    if (activatorEvent.type !== 'keydown') ignoreClickUntil.current = performance.now() + 250;
    if (!over || active.id === over.id) return;
    const section = preferences[active.id]?.pinned ? pinned : unpinned;
    const from = section.findIndex(({ id }) => id === active.id);
    const to = section.findIndex(({ id }) => id === over.id);
    if (from < 0 || to < 0) return;
    const sectionIds = new Set(section.map(({ id }) => id));
    const reordered = arrayMove(section, from, to);
    let index = 0;
    setOrder(orderedChannels.map(({ id }) => sectionIds.has(id) ? reordered[index++].id : id));
  }

  function renderList(items: Channel[], label: string) {
    return (
      <SortableContext items={items.map(({ id }) => id)} strategy={verticalListSortingStrategy}>
        <ul aria-label={label}>{items.map(renderChannel)}</ul>
      </SortableContext>
    );
  }

  function renderChannel(channel: Channel) {
    const isPinned = preferences[channel.id]?.pinned;
    const { readCursor, manuallyUnread } = channel;
    const latestCursor = channel.latestMessageCursor;
    const hasNewMessages = Boolean(latestCursor && latestCursor > (readCursor ?? ''));
    const unread = manuallyUnread || hasNewMessages;
    const href = `/channels/${channel.id}`;
    return (
      <SortableChannel key={channel.id} id={channel.id} name={channel.name}>
        <ContextMenu>
          <ContextMenuTrigger asChild>
            <div className="channel-row">
              <NavLink to={href} title={channel.name} draggable={false} aria-label={unread ? t('channels.unreadLabel', { name: channel.name }) : channel.name}>
                <ChannelAvatar avatarIds={channel.avatarIds ?? []} avatarBotIds={channel.avatarBotIds} />
                <span className="channel-summary">
                  <span className="channel-name">{channel.name}</span>
                  <span className="channel-preview">{channel.latestMessagePreview}</span>
                </span>
                {unread && <span className="channel-unread" aria-hidden="true" />}
              </NavLink>
            </div>
          </ContextMenuTrigger>
          <ContextMenuContent className="min-w-48">
            <ContextMenuItem onSelect={() => update(channel.id, { pinned: !isPinned })}>
              <Pin />{isPinned ? t('channels.unpin') : t('channels.pin')}
            </ContextMenuItem>
            <ContextMenuItem onSelect={() => {
              setReadError(false);
              void onReadStateChanged(channel.id, unread
                ? { unread: false, cursor: latestCursor }
                : { unread: true }).catch(() => setReadError(true));
            }}>
              <BellDot />{unread ? t('channels.markRead') : t('channels.markUnread')}
            </ContextMenuItem>
            <ContextMenuItem onSelect={() => window.open(href, '_blank', 'popup,noopener,noreferrer,width=1120,height=760')}>
              <ExternalLink />{t('channels.openWindow')}
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem onSelect={() => openPanel({ kind: 'rename', channel }, channel.name)}>
              <SquarePen />{t(channel.defaultBotId ? 'channels.renameBot' : 'channels.rename')}
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem onSelect={() => void copyId(channel)}>
              <Copy />{t('channels.copyId')}
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem variant="destructive" onSelect={() => openPanel({ kind: 'delete', channel })}>
              <Trash2 />{t(channel.defaultBotId ? 'channels.deleteBot' : 'channels.delete')}
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
      </SortableChannel>
    );
  }

  return (
    <>
      <header className="sidebar-brand">
        <h1>LibreBots</h1>
        <div className="sidebar-actions">
          <SettingsDialog panels={settingsPanels} />
          {createBotAction}
        </div>
      </header>
      <ScrollArea className="sidebar-scroll">
        <nav className="sidebar-channels" aria-label={t('channels.title')} onClickCapture={(event) => {
          if (performance.now() >= ignoreClickUntil.current) return;
          event.preventDefault();
          event.stopPropagation();
        }}>
          {readError && <p role="alert">{t('channels.readStateError')}</p>}
          {status === 'loading' && <p role="status">{t('channels.loading')}</p>}
          {status === 'error' && <p role="status">{t('channels.loadError')}</p>}
          {status === 'ready' && channels.length === 0 && <p>{t('channels.empty')}</p>}
          <DndContext sensors={sensors} collisionDetection={sectionCollision} onDragEnd={reorderChannels}>
            {pinned.length > 0 && renderList(pinned, t('channels.pinned'))}
            {unpinned.length > 0 && renderList(unpinned, t('channels.unpinned'))}
          </DndContext>
        </nav>
      </ScrollArea>
      <Dialog open={panel !== null && panel.kind !== 'delete'} onOpenChange={closePanel}>
        {panel?.kind === 'rename' && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t(panel.channel.defaultBotId ? 'channels.renameBot' : 'channels.rename')}</DialogTitle>
              <DialogDescription>{t('channels.renameDescription', { name: panel.channel.name })}</DialogDescription>
            </DialogHeader>
            <form onSubmit={saveName} className="grid gap-4">
              <Label htmlFor="channel-menu-name">{t('common.name')}</Label>
              <Input id="channel-menu-name" autoFocus value={draft} maxLength={100} required
                onChange={(event) => setDraft(event.target.value)} />
              {error && <p role="alert">{translateError(t, error.key, error.cause)}</p>}
              <DialogFooter><Button type="submit" disabled={saving || !draft.trim()}>{t('common.save')}</Button></DialogFooter>
            </form>
          </DialogContent>
        )}
        {panel?.kind === 'copy' && (
          <DialogContent>
            <DialogHeader><DialogTitle>{t('channels.id')}</DialogTitle><DialogDescription>{t('channels.copyDescription')}</DialogDescription></DialogHeader>
            <Input aria-label={t('channels.id')} readOnly value={panel.channel.id} onFocus={(event) => event.currentTarget.select()} />
          </DialogContent>
        )}
      </Dialog>
      <AlertDialog open={panel?.kind === 'delete'} onOpenChange={closePanel}>
        {panel?.kind === 'delete' && (
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t(panel.channel.defaultBotId ? 'channels.deleteBotTitle' : 'channels.deleteTitle', { name: panel.channel.name })}</AlertDialogTitle>
              <AlertDialogDescription>{t(panel.channel.defaultBotId ? 'channels.deleteBotDescription' : 'channels.deleteDescription')}</AlertDialogDescription>
            </AlertDialogHeader>
            {error && <p role="alert">{translateError(t, error.key, error.cause)}</p>}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={saving}>{t('common.cancel')}</AlertDialogCancel>
              <Button type="button" variant="destructive" disabled={saving} onClick={() => void deleteChannel(panel.channel)}>
                {t(saving ? 'channels.deleting' : panel.channel.defaultBotId ? 'channels.deleteBot' : 'channels.delete')}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        )}
      </AlertDialog>
    </>
  );
}
