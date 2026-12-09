import { useI18n } from '@/i18n';
import { Fragment, useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import { MessageBubbles } from '@/components/MessageBubbles';
import { useParams } from 'react-router-dom';
import { api, type Channel, type PendingReply, type Conversation, type ChatReply } from '../api';
import { ChatReplyStatus } from '@/components/ChatReplyStatus';
import { BotAvatar } from '@/components/BotAvatar';
import { ChatComposer } from '@/components/ChatComposer';
import { ChatAgentHeader } from '@/components/ChatAgentHeader';
import { ChatGroupHeader } from '@/components/ChatGroupHeader';
import { useAgentActivity } from '@/lib/agent-activity';

const messageBreakMs = 60 * 60 * 1000;

function PendingAgentReply({ bot, showAvatar }: { bot: PendingReply; showAvatar: boolean }) {
  const { t } = useI18n();
  const phase = useAgentActivity(bot.id)?.phase;
  return (
    <div className="chat-reply-pending">
      {showAvatar && <BotAvatar id={bot.avatarId} botId={bot.id} className="chat-reply-avatar" />}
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
  const showMessageAvatars = Boolean(channel && !channel.defaultBotId);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [conversationError, setConversationError] = useState(false);
  const conversationLoaded = conversation !== null;
  const messages = conversation?.messages ?? [];
  const pendingReplies = conversation?.pendingReplies ?? [];
  const replies = conversation?.replies ?? [];
  const [bots, setBots] = useState<PendingReply[]>([]);
  const messagesRef = useRef<HTMLDivElement>(null);
  const pinnedToBottom = useRef(true);
  const composerRef = useRef<HTMLDivElement>(null);
  const latestRequest = useRef(0);
  const activeChannel = useRef(id);
  activeChannel.current = id;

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
    if (list) {
      pinnedToBottom.current = true;
      list.scrollTop = list.scrollHeight;
    }
  }, [messages[messages.length - 1]?.id, pendingReplies.map((bot) => bot.id).join(','), replies.map((reply) => `${reply.messageId}:${reply.botId}:${reply.state}`).join(',')]);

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

  async function retryReply(reply: ChatReply) {
    const channelId = id!;
    await api.channels.retryReply(channelId, reply.messageId, reply.botId, reply.attempts);
    if (activeChannel.current !== channelId) return;
    setConversation((current) => current && { ...current, replies: current.replies.map((item) =>
      item.messageId === reply.messageId && item.botId === reply.botId
        ? { ...item, state: 'queued', errorCode: null, errorDetail: null } : item) });
    await loadConversation();
  }

  const botsById = new Map(bots.map((bot) => [bot.id, bot]));
  const mentionNames = useMemo(() => Object.fromEntries([
    ['everyone', t('chat.everyone')], ...bots.map((bot) => [bot.id, bot.name])
  ]), [bots, locale]);
  const memberBots = (channel?.avatarBotIds ?? []).flatMap((id) => {
    const bot = botsById.get(id);
    return bot ? [bot] : [];
  });
  const timestampFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });

  function onImageLoad() {
    const list = messagesRef.current;
    if (list && pinnedToBottom.current) list.scrollTop = list.scrollHeight;
  }

  return (
    <div className="channel-chat" aria-label={channel?.name ?? t('chat.title')}>
      <div className="chat-container">
        {channel && (channel.defaultBotId
          ? <ChatAgentHeader agents={memberBots} channelId={channel.id} />
          : <ChatGroupHeader channel={channel} members={memberBots} bots={bots} onChannelChanged={onChannelChanged} />)}
        <div className="messages-list" ref={messagesRef} aria-busy={!conversationLoaded && !conversationError}
          onScroll={() => {
            const list = messagesRef.current;
            if (list) pinnedToBottom.current = list.scrollHeight - list.scrollTop - list.clientHeight < 64;
          }}>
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
                      {!isUser && showMessageAvatars && (
                        <BotAvatar id={bot?.avatarId ?? 1} botId={msg.authorBotId} className="message-avatar" label={bot?.name ?? msg.deletedBotName ?? t('chat.unknownBot')} />
                      )}
                      <div className="message-body">
                        <MessageBubbles message={msg} channelId={id!} mentions={mentionNames} unknownBot={t('chat.unknownBot')}
                          labels={{ preview: t('chat.previewImage'), download: t('chat.downloadImage'), close: t('common.close'), unavailable: t('chat.imageUnavailable') }}
                          onImageLoad={onImageLoad} />
                      </div>
                    </article>
                    {replies.filter((reply) => reply.messageId === msg.id).map((reply) => (
                      <ChatReplyStatus key={`${reply.botId}:${reply.attempts}`} reply={reply} bot={botsById.get(reply.botId)}
                        showAvatar={showMessageAvatars}
                        canRetry={channel?.includeUser === true && reply.canRetry} onRetry={() => retryReply(reply)} />
                    ))}
                  </Fragment>
                );
              })
            )}
            <div className="chat-reply-status" role="status">
              {pendingReplies.filter((bot) => !replies.some((reply) => reply.botId === bot.id && reply.state !== 'failed'))
                .map((bot) => <PendingAgentReply key={bot.id} bot={bot} showAvatar={showMessageAvatars} />)}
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
