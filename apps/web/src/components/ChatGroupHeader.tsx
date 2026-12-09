import { useState } from 'react';
import { ChevronRight, UserMinus, UserPlus } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { BotAvatar, ChannelAvatar } from '@/components/BotAvatar';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { ChatDetailPanel } from '@/components/ChatDetailPanel';
import { WorkspaceDesktop } from '@/components/WorkspaceDesktop';
import { translateError, useI18n } from '@/i18n';
import { api, type Channel, type PendingReply } from '@/api';

export function ChatGroupHeader({ channel, members, bots, onChannelChanged }: {
  channel: Channel;
  members: PendingReply[];
  bots: PendingReply[];
  onChannelChanged: (channel: Channel) => void;
}) {
  const { t } = useI18n();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const available = bots.filter((bot) => !channel.avatarBotIds.includes(bot.id));
  const atCapacity = channel.avatarBotIds.length >= 6;

  async function changeMember(botId: string, action: 'add' | 'remove') {
    setSaving(true);
    setError('');
    try {
      const request = action === 'add' ? api.channels.addMember : api.channels.removeMember;
      const { channel: updated } = await request(channel.id, botId);
      onChannelChanged(updated);
    } catch (failure) {
      setError(translateError(t, action === 'add' ? 'channels.addError' : 'chat.removeMemberError', failure));
    } finally {
      setSaving(false);
    }
  }

  return (
    <header className="chat-agent-header">
      <div className="chat-agent-lane">
        <WorkspaceDesktop />
        <Dialog.Root>
          <Dialog.Trigger className="chat-agent-trigger">
            <ChannelAvatar avatarIds={channel.avatarIds} avatarBotIds={channel.avatarBotIds} />
            <span className="chat-group-name">{channel.name}</span>
            <ChevronRight className="chat-agent-chevron" aria-hidden="true" />
          </Dialog.Trigger>
          <ChatDetailPanel title={channel.name}
            avatar={<ChannelAvatar avatarIds={channel.avatarIds} avatarBotIds={channel.avatarBotIds} />}>
              <section className="space-y-3 px-1 text-sm" aria-label={t('chat.groupMembers')}>
                {members.length === 0 && <p>{t('chat.groupMembersEmpty')}</p>}
                <ul className="chat-group-members">
                  {members.map((bot) => (
                    <li key={bot.id}>
                      <BotAvatar id={bot.avatarId} botId={bot.id} className="size-10 shrink-0" />
                      <span>{bot.name}</span>
                      <Button type="button" size="icon-lg" className="rounded-full" disabled={saving}
                        title={t('chat.removeNamedMember', { name: bot.name })}
                        aria-label={t('chat.removeNamedMember', { name: bot.name })}
                        onClick={() => void changeMember(bot.id, 'remove')}>
                        <UserMinus aria-hidden="true" />
                      </Button>
                    </li>
                  ))}
                </ul>
                {atCapacity ? <p>{t('chat.groupMembersFull')}</p> : (
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild>
                      <Button type="button" variant="outline" size="icon-lg" className="rounded-full" disabled={saving}
                        aria-label={t('chat.addMember')} title={t('chat.addMember')}>
                        <UserPlus aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-56 rounded-xl">
                      {available.length === 0 && <DropdownMenuItem disabled>{t('chat.noAvailableMembers')}</DropdownMenuItem>}
                      {available.map((bot) => (
                        <DropdownMenuItem key={bot.id} className="min-h-10 gap-2 rounded-lg"
                          onSelect={() => void changeMember(bot.id, 'add')}>
                          <BotAvatar id={bot.avatarId} className="size-7" />
                          <span className="min-w-0 truncate">{bot.name}</span>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
                {error && <p role="alert">{error}</p>}
              </section>
          </ChatDetailPanel>
        </Dialog.Root>
      </div>
    </header>
  );
}
