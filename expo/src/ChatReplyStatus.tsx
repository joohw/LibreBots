import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { AlertCircle } from 'lucide-react-native';
import { replyErrorKey } from '../../packages/shared/src/reply-errors';
import type { Api, Bot, ChatReply } from './api';
import { Action, Feedback, useAction } from './forms';
import { useTranslatedError, useTranslation } from './i18n';
import type { Colors } from './theme';

export function ChatReplyStatus({ api, channelId, reply, bot, colors, canRetry, refresh }: {
  api: Api; channelId: string; reply: ChatReply; bot?: Bot; colors: Colors; canRetry: boolean; refresh: () => void;
}) {
  const t = useTranslation();
  const errorText = useTranslatedError();
  const action = useAction();
  const name = bot?.name ?? t('chat.unknownBot');
  return <View accessibilityLiveRegion="polite" style={[styles.status, { backgroundColor: colors.messageBot, borderColor: colors.border }]}>
    {reply.state === 'failed' ? <>
      <View style={styles.row}><AlertCircle size={17} color={colors.danger} /><Text style={{ color: colors.danger }}>{t('chat.replyFailed', { name })}</Text></View>
      <Text style={{ color: colors.foreground }}>{t(replyErrorKey(reply.errorCode))}{reply.errorDetail ? ` (${reply.errorDetail})` : ''}</Text>
      {canRetry && <Action title={t('chat.retryReply')} colors={colors} busy={action.busy}
        onPress={() => void action.run(async () => { await api.retryReply(channelId, reply); refresh(); })} secondary />}
      {Boolean(action.error) && <Feedback colors={colors} message={errorText(action.error, 'chat.retryError')} error />}
    </> : <View style={styles.row}><ActivityIndicator size="small" color={colors.muted} />
      <Text style={{ color: colors.muted }}>{t(reply.state === 'queued' ? 'chat.replyQueued' : 'chat.replying', { name })}</Text>
    </View>}
  </View>;
}
const styles = StyleSheet.create({
  status: { alignSelf: 'flex-start', maxWidth: '88%', gap: 8, marginBottom: 12, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
});
