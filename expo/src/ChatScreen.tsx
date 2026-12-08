import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Image, Keyboard, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { ChevronLeft, Ellipsis, Paperclip } from 'lucide-react-native';
import { useActivity } from './activity';
import type { Api, Attachment, Bot, Channel, Message, OutgoingMessage } from './api';
import { Composer } from './Composer';
import { EdgeFade } from './EdgeFade';
import { FloatingHeader } from './FloatingHeader';
import type { DraftStore } from './DraftStore';
import { useLabels } from './labels';
import type { Colors } from './theme';
import { IconButton, Status } from './ui';
import { BotAvatar } from './BotAvatar';
import { ChatMenu } from './ChatMenu';
import { usePolling } from './usePolling';

const timeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const messageBreak = 60 * 60 * 1000;
const composerFade = 24;

export function ChatScreen({ api, channel, bots, drafts, foreground: appForeground, colors, onBack, onRead, onBot, onMenuChanged }: {
  api: Api; channel: Channel; bots: Map<string, Bot>; drafts: DraftStore; foreground: boolean;
  colors: Colors; onBack: () => void; onRead: () => void; onBot: (bot: Bot) => void;
  onMenuChanged: () => void;
}) {
  const foreground = useIsFocused() && appForeground;
  const activity = useActivity(api.activity, foreground);
  const labels = useLabels();
  const { id } = channel;
  const load = useCallback((signal: AbortSignal) => api.conversation(id, signal), [api, id]);
  const { data, failed, refresh } = usePolling(load, 1400, foreground);
  const insets = useSafeAreaInsets();
  const [atEnd, setAtEnd] = useState(true);
  const [menuAnchor, setMenuAnchor] = useState<{ right: number; bottom: number }>();
  const menuTrigger = useRef<View>(null);
  const [composerHeight, setComposerHeight] = useState(0);
  const lastRead = useRef<string | null | undefined>(undefined);
  const list = useRef<FlatList<Message>>(null);
  const listSize = useRef({ content: 0, viewport: 0 });
  const messages = data?.messages ?? [];
  const followLatest = useRef(true);
  const cursor = data && (data.messages.length ? data.messages[data.messages.length - 1].cursor : null);
  const members = (channel.avatarBotIds ?? []).flatMap((botId) => {
    const bot = bots.get(botId);
    return bot ? [bot] : [];
  });

  useEffect(() => {
    if (!foreground || !atEnd || cursor === undefined || cursor === lastRead.current) return;
    const controller = new AbortController();
    let retry: ReturnType<typeof setTimeout>;

    async function markRead() {
      try {
        await api.markRead(id, cursor ?? null, controller.signal);
        if (!controller.signal.aborted) {
          lastRead.current = cursor;
          onRead();
        }
      } catch {
        if (!controller.signal.aborted) retry = setTimeout(markRead, 3000);
      }
    }

    void markRead();
    return () => {
      controller.abort();
      clearTimeout(retry);
    };
  }, [api, cursor, id, foreground, atEnd, onRead]);

  async function send(message: OutgoingMessage) {
    await api.send(id, message);
    followLatest.current = true;
    setAtEnd(true);
    scrollToLatest();
    refresh();
  }

  function scrollToLatest() {
    const { content, viewport } = listSize.current;
    if (followLatest.current && viewport > 0) {
      // FlatList.scrollToEnd omits content padding from its estimated offset.
      list.current?.scrollToOffset({ offset: Math.max(0, content - viewport), animated: false });
    }
  }

  function botName(botId: string) {
    return botId === 'everyone' ? labels.everyone : bots.get(botId.toLowerCase())?.name ?? labels.unknownBot;
  }

  function messageText(message: Message) {
    if (message.parts) {
      return message.parts.map((part, index) => part.type === 'text' ? part.text : part.type === 'mention'
        ? <Text key={index} style={styles.mention}>@{botName(part.id)}</Text>
        : null);
    }
    return message.content.replace(/@([a-f0-9-]{36})\b/gi, (token, botId) =>
      bots.has(botId.toLowerCase()) ? `@${botName(botId)}` : token);
  }

  function renderAttachment(file: Attachment) {
    const uri = api.attachment(id, file.id);
    return (
      <Pressable key={file.id} accessibilityRole="link" accessibilityLabel={file.name}
        onPress={() => void Linking.openURL(uri).catch(() => Alert.alert(labels.attachmentError))}>
        {file.mediaType.startsWith('image/') ? (
          <Image source={{ uri }} accessibilityLabel={file.name} style={styles.image} resizeMode="contain" />
        ) : (
          <View style={styles.file}>
            <Paperclip size={16} color={colors.foreground} />
            <Text style={[styles.fileName, { color: colors.foreground }]}>{file.name || labels.untitledFile}</Text>
          </View>
        )}
      </Pressable>
    );
  }

  function renderMessage(message: Message, index: number) {
    const self = Boolean(message.authorUserId);
    const sentAt = Date.parse(message.createdAt);
    const older = messages[index - 1];
    const showTime = Number.isFinite(sentAt) && (!older || sentAt - Date.parse(older.createdAt) > messageBreak);
    const text = messageText(message);
    return (
      <View style={styles.lane}>
        {showTime && <Text style={[styles.time, { color: colors.muted }]}>{timeFormat.format(sentAt)}</Text>}
        <View style={[styles.message, self && styles.messageSelf]}>
          <View style={[styles.bubble, { backgroundColor: self ? colors.messageUser : colors.messageBot }, self ? styles.selfBubble : styles.botBubble]}>
            {!self && !channel.defaultBotId && (
              <Text style={[styles.sender, { color: colors.muted }]}>
                {message.authorBotId ? botName(message.authorBotId) : message.deletedBotName ?? labels.unknownBot}
              </Text>
            )}
            {typeof text === 'string' ? Boolean(text) && <Text selectable style={[styles.body, { color: colors.foreground }]}>{text}</Text>
              : text.some(Boolean) && <Text selectable style={[styles.body, { color: colors.foreground }]}>{text}</Text>}
            {message.attachments?.map(renderAttachment)}
          </View>
        </View>
      </View>
    );
  }

  const bottom = Math.max(insets.bottom, 12);
  const paddingBottom = channel.includeUser ? composerHeight + bottom + composerFade : 10;

  return (
    <KeyboardAvoidingView behavior="padding" automaticOffset enabled={channel.includeUser}
      keyboardVerticalOffset={12 - bottom} style={[styles.screen, { backgroundColor: colors.background }]}>
      <SafeAreaView style={styles.screen} edges={['left', 'right']}>
        <FloatingHeader background={colors.background} minHeight={82} style={styles.header} header={<>
          <View pointerEvents="box-none" style={[styles.headerStart, channel.defaultBotId && styles.headerSide]}>
            <IconButton label={labels.back} colors={colors} onPress={onBack}>
              <ChevronLeft size={22} color={colors.foreground} />
            </IconButton>
            {channel.defaultBotId && (
              <Text accessibilityRole="header" numberOfLines={1} style={[styles.title, styles.botTitle, { color: colors.foreground }]}>
                {bots.get(channel.defaultBotId)?.name ?? channel.name}
              </Text>
            )}
          </View>
          <View pointerEvents="box-none" style={[styles.headerProfile, !channel.defaultBotId && styles.headerSide]}>
            <View pointerEvents="box-none" style={styles.headerAvatars}>
              {channel.avatarIds.map((avatarId, index) => {
                const botId = channel.avatarBotIds?.[index] ?? channel.defaultBotId;
                const avatar = <BotAvatar id={avatarId} size={channel.avatarIds.length === 1 ? 44 : 24}
                  animate={foreground} phase={botId ? activity[botId]?.phase : undefined} />;
                if (!botId) return <View key={index}>{avatar}</View>;
                const bot = bots.get(botId) ?? { id: botId, name: channel.defaultBotId ? channel.name : labels.unknownBot, avatarId };
                return (
                  <Pressable key={botId} accessibilityRole="button" accessibilityLabel={`${labels.botDetails} · ${bot.name}`}
                    hitSlop={channel.avatarIds.length === 1 ? 6 : 2} onPress={() => {
                      Keyboard.dismiss();
                      onBot(bot);
                    }}>
                    {avatar}
                  </Pressable>
                );
              })}
            </View>
            {!channel.defaultBotId && (
              <Text accessibilityRole="header" numberOfLines={1} style={[styles.title, { color: colors.foreground }]}>{channel.name}</Text>
            )}
          </View>
          <View ref={menuTrigger} collapsable={false} pointerEvents="box-none" style={[styles.headerEnd, channel.defaultBotId && styles.headerSide]}>
            <IconButton label={channel.defaultBotId ? labels.botMenu : labels.channelMenu} colors={colors} onPress={() => {
              Keyboard.dismiss();
              menuTrigger.current?.measureInWindow((x, y, width, height) => {
                setMenuAnchor({ right: x + width, bottom: y + height });
              });
            }}>
              <Ellipsis size={22} color={colors.foreground} />
            </IconButton>
          </View>
        </>}>
          {(paddingTop) => data && (messages.length > 0 || data.pendingReplies.length > 0) ? (
            <FlatList
              ref={list}
              data={messages}
              keyExtractor={(message) => message.id}
              renderItem={({ item, index }) => renderMessage(item, index)}
              onContentSizeChange={(_width, height) => {
                listSize.current.content = height;
                scrollToLatest();
              }}
              onLayout={({ nativeEvent }) => {
                listSize.current.viewport = nativeEvent.layout.height;
                scrollToLatest();
              }}
              onScroll={({ nativeEvent }) => {
                const nearEnd = nativeEvent.contentSize.height - nativeEvent.layoutMeasurement.height - nativeEvent.contentOffset.y <= 56;
                followLatest.current = nearEnd;
                setAtEnd(nearEnd);
              }}
              scrollEventThrottle={32}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
              style={styles.screen}
              contentInsetAdjustmentBehavior="never"
              contentContainerStyle={[styles.messages, { paddingTop, paddingBottom }]}
              ListFooterComponent={data.pendingReplies.length > 0 ? (
                <View accessibilityLiveRegion="polite" style={styles.lane}>
                  {data.pendingReplies.map((bot) => (
                    <View key={bot.id} style={styles.pending}>
                      <Text style={{ color: colors.muted }}>{bot.name} · {activity[bot.id]?.phase === 'tool' ? labels.tool : labels.reply}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            />
          ) : (
            <View style={[styles.screen, { paddingTop, paddingBottom: channel.includeUser ? paddingBottom : 0 }]}>
              <Status colors={colors} message={failed ? labels.messagesError : data ? labels.noMessages : undefined}
                retry={failed ? refresh : undefined} />
            </View>
          )}
        </FloatingHeader>
        {channel.includeUser ? (
          <View pointerEvents="box-none" style={[styles.composer, {
            paddingBottom: bottom, paddingLeft: insets.left, paddingRight: insets.right,
          }]}>
            <EdgeFade background={colors.background} edge="bottom" depth={composerFade} />
            <View pointerEvents="box-none" onLayout={({ nativeEvent }) => setComposerHeight(nativeEvent.layout.height)}>
              <Composer draftStore={drafts.forChannel(id)} members={members} colors={colors} onSend={send} />
            </View>
          </View>
        ) : (
          <Text style={[styles.readOnly, { color: colors.muted, paddingBottom: bottom }]}>{labels.readOnly}</Text>
        )}
        {menuAnchor && <ChatMenu api={api} anchor={menuAnchor} channel={channel} bot={channel.defaultBotId ? bots.get(channel.defaultBotId) : undefined}
          colors={colors} onBot={onBot} onChanged={onMenuChanged} onClose={() => setMenuAnchor(undefined)} />}
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 7 },
  headerStart: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerEnd: { alignItems: 'flex-end' },
  headerSide: { flex: 1, minWidth: 0 },
  headerProfile: { minWidth: 0, alignItems: 'center', gap: 2 },
  headerAvatars: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap' },
  title: { fontSize: 17, fontWeight: '700' },
  botTitle: { flexShrink: 1 },
  messages: { paddingHorizontal: 12 },
  composer: { position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 1 },
  lane: { width: '100%', maxWidth: 704, alignSelf: 'center' },
  time: { fontSize: 12, alignSelf: 'center', marginVertical: 9 },
  message: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginBottom: 12 },
  messageSelf: { justifyContent: 'flex-end' },
  bubble: { maxWidth: '88%', flexShrink: 1, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 16, gap: 6 },
  selfBubble: { borderBottomRightRadius: 5 },
  botBubble: { borderBottomLeftRadius: 5 },
  body: { fontSize: 15, lineHeight: 23 },
  sender: { fontSize: 12, fontWeight: '600' },
  mention: { fontWeight: '700' },
  image: { width: 210, height: 150, maxWidth: '100%', borderRadius: 7 },
  file: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  fileName: { flexShrink: 1, textDecorationLine: 'underline' },
  pending: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  readOnly: { paddingHorizontal: 12, paddingTop: 9, textAlign: 'center' },
});
