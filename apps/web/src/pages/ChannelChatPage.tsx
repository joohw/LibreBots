import { useI18n } from '@/i18n';
import { Fragment, useState, useEffect, useLayoutEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { api, attachmentUrl, type Channel, type ChatMessage, type PendingReply } from '../api';
import { BotAvatar } from '@/components/BotAvatar';
import { ChatComposer } from '@/components/ChatComposer';
import { ChatAgentHeader } from '@/components/ChatAgentHeader';
import { ChatGroupHeader } from '@/components/ChatGroupHeader';
import { Paperclip } from 'lucide-react';
import { useAgentActivity } from '@/lib/agent-activity';

const messageBreakMs = 60 * 60 * 1000;

function PendingAgentReply({ bot }: { bot: PendingReply }) {
  const { t } = useI18n();
  const phase = useAgentActivity(bot.id)?.phase;
  return (
    <div className="chat-reply-pending">
      <BotAvatar id={bot.avatarId} botId={bot.id} className="chat-reply-avatar" />
      <span>{t(phase === 'tool' ? 'chat.usingTool' : 'chat.replying', { name: bot.name })}</span>
    </div>
  );
}

export default function ChannelChatPage({ sidebarChannel, onChannelChanged, onViewed, botRevision }: {
  sidebarChannel?: Channel;
  onChannelChanged: (channel: Channel) => void;
  onViewed: (channelId: string, cursor: string | null) => Promise<void>;
  botRevision: number;
}) {
  const { locale, t } = useI18n();
  const { id } = useParams<{ id: string }>();
  const [loadedChannel, setChannel] = useState<Channel | null>(null);
  const channel = sidebarChannel ?? loadedChannel;
  const [conversation, setConversation] = useState<{ messages: ChatMessage[]; pendingReplies: PendingReply[] } | null>(null);
  const [conversationError, setConversationError] = useState(false);
  const conversationLoaded = conversation !== null;
  const messages = conversation?.messages ?? [];
  const pendingReplies = conversation?.pendingReplies ?? [];
  const [bots, setBots] = useState<PendingReply[]>([]);
  const messagesRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  const latestRequest = useRef(0);

  useEffect(() => {
    if (id) {
      loadAll();
      let stopped = false;
      let timeout: number;
      async function pollConversation() {
        await loadConversation();
        if (!stopped) timeout = window.setTimeout(pollConversation, 1200);
      }
      void pollConversation();
      return () => {
        stopped = true;
        window.clearTimeout(timeout);
        latestRequest.current++;
      };
    }
  }, [id, botRevision]);

  useLayoutEffect(() => {
    const list = messagesRef.current;
    const composer = composerRef.current;
    if (!list || !composer) return;

    function reserveSpace() {
      if (!list || !composer) return;
      const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight <= 2;
      list.style.setProperty('--chat-composer-height', `${composer.offsetHeight}px`);
      if (atBottom) list.scrollTop = list.scrollHeight;
    }

    reserveSpace();
    const observer = new ResizeObserver(reserveSpace);
    observer.observe(composer);
    return () => {
      observer.disconnect();
      list.style.removeProperty('--chat-composer-height');
    };
  }, [channel?.includeUser]);

  useLayoutEffect(() => {
    const list = messagesRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages[messages.length - 1]?.id, pendingReplies.map((bot) => bot.id).join(',')]);

  const latestCursor = messages.length ? messages[messages.length - 1].cursor : null;
  useEffect(() => {
    if (!id || !conversationLoaded || latestCursor === undefined) return;
    let stopped = false;
    let saving = false;
    let retry: number;
    const markViewed = () => {
      window.clearTimeout(retry);
      if (stopped || saving || document.visibilityState !== 'visible') return;
      saving = true;
      void onViewed(id, latestCursor).catch(() => {
        if (!stopped) retry = window.setTimeout(markViewed, 3000);
      }).finally(() => { saving = false; });
    };
    markViewed();
    document.addEventListener('visibilitychange', markViewed);
    return () => {
      stopped = true;
      window.clearTimeout(retry);
      document.removeEventListener('visibilitychange', markViewed);
    };
  }, [id, conversationLoaded, latestCursor, onViewed]);

  async function loadAll() {
    try {
      const [channelData, botsData] = await Promise.all([
        api.channels.get(id!),
        api.bots.list(),
      ]);
      setChannel(channelData);
      setBots(botsData);
    } catch (err) {
      console.error('Failed to load channel:', err);
    }
  }

  async function loadConversation() {
    const request = ++latestRequest.current;
    try {
      const data = await api.channels.getConversation(id!);
      if (request === latestRequest.current) {
        setConversation(data);
        setConversationError(false);
      }
    } catch (err) {
      if (request === latestRequest.current) setConversationError(true);
      console.error('Failed to load messages:', err);
    }
  }

  const botsById = new Map(bots.map((bot) => [bot.id, bot]));
  const memberBots = (channel?.avatarBotIds ?? []).flatMap((id) => {
    const bot = botsById.get(id);
    return bot ? [bot] : [];
  });
  const timestampFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });

  function renderFile(file: NonNullable<ChatMessage['attachments']>[number]) {
    const url = attachmentUrl(id!, file.id);
    return file.mediaType.startsWith('image/') ? (
      <a className="message-image" key={file.id} href={url} target="_blank" rel="noreferrer">
        <img src={url} alt={file.name} />
      </a>
    ) : (
      <a className="message-download chat-file-chip" key={file.id} href={url + '?download=1'} download={file.name}>
        <Paperclip size={14} /><span>{file.name}</span>
      </a>
    );
  }

  function renderMessage(message: ChatMessage) {
    if (message.parts) {
      return message.parts.map((part, index) => {
        switch (part.type) {
          case 'text': return part.text;
          case 'mention': {
            const name = part.id === 'everyone' ? t('chat.everyone')
              : bots.find((bot) => bot.id === part.id.toLowerCase())?.name ?? t('chat.unknownBot');
            return <span className="chat-mention" key={index}>@{name}</span>;
          }
          case 'attachment': {
            const file = message.attachments?.[part.index];
            return file && renderFile(file);
          }
        }
      });
    }
    return <>
      {message.content.replace(/@([a-f0-9-]{36})\b/gi, (token, botId) => {
        const recipient = bots.find((bot) => bot.id === botId.toLowerCase());
        return recipient ? '@' + recipient.name : token;
      })}
      {!!message.attachments?.length && <div className="message-attachments">{message.attachments.map(renderFile)}</div>}
    </>;
  }

  return (
    <div className="channel-chat" aria-label={channel?.name ?? t('chat.title')}>
      <div className="chat-container">
        {channel && (channel.defaultBotId
          ? <ChatAgentHeader agents={memberBots} channelId={channel.id} />
          : <ChatGroupHeader channel={channel} members={memberBots} bots={bots} onChannelChanged={onChannelChanged} />)}
        <div className="messages-list" ref={messagesRef} aria-busy={!conversationLoaded && !conversationError}>
          <div className="message-lane">
            {!conversationLoaded ? (
              conversationError && <p className="empty-chat" role="status">{t('chat.loadMessagesError')}</p>
            ) : messages.length === 0 && pendingReplies.length === 0 ? (
              <p className="empty-chat">
                {t(channel?.includeUser === false ? 'chat.emptyBotsOnly' : 'chat.empty')}
              </p>
            ) : (
              messages.map((msg, index) => {
                const isUser = Boolean(msg.authorUserId);
                const bot = bots.find((item) => item.id === msg.authorBotId);
                const previousMessage = messages[index - 1];
                const sentAt = Date.parse(msg.createdAt);
                const showTimestamp = previousMessage && sentAt - Date.parse(previousMessage.createdAt) > messageBreakMs;
                return (
                  <Fragment key={msg.id}>
                    {showTimestamp && (
                      <time className="message-timestamp" dateTime={msg.createdAt}>
                        {timestampFormat.format(sentAt)}
                      </time>
                    )}
                    <article className={isUser ? "message message-user" : "message"}>
                      {!isUser && (
                        <BotAvatar id={bot?.avatarId ?? 1} botId={msg.authorBotId} className="message-avatar" label={bot?.name ?? msg.deletedBotName ?? t('chat.unknownBot')} />
                      )}
                      <div className="message-body">
                        <div className="message-content">{renderMessage(msg)}</div>
                      </div>
                    </article>
                  </Fragment>
                );
              })
            )}
            <div className="chat-reply-status" role="status">
              {pendingReplies.map((bot) => <PendingAgentReply key={bot.id} bot={bot} />)}
            </div>
          </div>
        </div>

        {channel?.includeUser && (
          <div className="chat-composer-overlay" ref={composerRef}>
            <ChatComposer members={memberBots}
              placeholder={t('chat.placeholderWithName', { name: channel.name })}
              send={async (content, attachments, parts) => {
                await api.channels.postMessage(id!, content, attachments, parts);
                await loadConversation();
              }} />
          </div>
        )}
      </div>
    </div>
  );
}
