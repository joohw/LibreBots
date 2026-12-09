import { memo, useState } from 'react';
import { Alert, Image, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Download, ImageOff, Paperclip, X } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { splitMessageBubbles } from '../../packages/shared/src/message-bubbles';
import type { Api, Message } from './api';
import { useTranslation } from './i18n';
import { MessageMarkdown } from './MessageMarkdown';
import type { Colors } from './theme';
import { IconButton } from './ui';
import { fitImage } from './image-size';

function MessageImage({ uri, colors }: { uri: string; colors: Colors }) {
  const t = useTranslation();
  const viewport = useWindowDimensions();
  const [source, setSource] = useState({ width: 280, height: 175 });
  const [failed, setFailed] = useState(false);
  const [preview, setPreview] = useState(false);
  const size = fitImage(source.width, source.height, Math.min(512, (Math.min(704, viewport.width - 24)) * 0.88), Math.min(448, viewport.height * 0.6));
  if (failed) return <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(uri).catch(() => Alert.alert(t('chat.imageUnavailable')))}
    style={[styles.file, { padding: 14, backgroundColor: colors.messageBot, borderRadius: 14 }]}>
    <ImageOff size={20} color={colors.muted} /><Text style={{ color: colors.muted }}>{t('chat.imageUnavailable')}</Text>
  </Pressable>;
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={t('chat.previewImage')} onPress={() => setPreview(true)}
      style={[styles.imageBubble, size]}>
      <Image source={{ uri }} accessibilityLabel={t('chat.previewImage')} resizeMode="contain" style={size}
        onLoad={({ nativeEvent: { source: loaded } }) => { if (loaded.width > 0 && loaded.height > 0) setSource(loaded); }}
        onError={() => setFailed(true)} />
    </Pressable>
    <Modal visible={preview} animationType="fade" onRequestClose={() => setPreview(false)} presentationStyle="fullScreen">
      <SafeAreaView style={styles.preview}>
        <View style={styles.toolbar}>
          <IconButton label={t('chat.downloadImage')} colors={colors} onPress={() => void Linking.openURL(`${uri}?download=1`).catch(() => Alert.alert(t('chat.imageUnavailable')))}><Download color="white" size={22} /></IconButton>
          <IconButton label={t('common.close')} colors={colors} onPress={() => setPreview(false)}><X color="white" size={24} /></IconButton>
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.previewContent} minimumZoomScale={1} maximumZoomScale={4}
          centerContent bouncesZoom>
          <Image source={{ uri }} accessibilityLabel={t('chat.previewImage')} resizeMode="contain"
            style={{ width: viewport.width, height: Math.max(100, viewport.height - 140) }} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  </>;
}

export const MessageBubbles = memo(function MessageBubbles({ api, channelId, message, mentions, colors }: {
  api: Api; channelId: string; message: Message; mentions: Record<string, string>; colors: Colors;
}) {
  const t = useTranslation();
  const self = Boolean(message.authorUserId);
  return <View style={[styles.stack, self && { alignItems: 'flex-end' }]}>
    {splitMessageBubbles(message, mentions, t('chat.unknownBot')).map((bubble, index) => {
      const style = [styles.bubble, { backgroundColor: self ? colors.messageUser : colors.messageBot }, self ? { borderBottomRightRadius: 5 } : { borderBottomLeftRadius: 5 }];
      if (bubble.type === 'text') return <View key={`text-${index}`} style={style}>
        <MessageMarkdown content={bubble.text} mentions={mentions} colors={colors} />
      </View>;
      const { file } = bubble;
      const uri = api.attachment(channelId, file.id);
      return file.mediaType.startsWith('image/') ? <MessageImage key={file.id} uri={uri} colors={colors} />
        : <Pressable key={file.id} accessibilityRole="link" accessibilityLabel={file.name} style={style}
          onPress={() => void Linking.openURL(`${uri}?download=1`).catch(() => Alert.alert(t('chat.attachment')))}>
          <View style={styles.file}><Paperclip size={16} color={colors.foreground} /><Text style={{ color: colors.foreground, flexShrink: 1 }}>{file.name}</Text></View>
        </Pressable>;
    })}
  </View>;
});
const styles = StyleSheet.create({
  stack: { alignItems: 'flex-start', gap: 7, maxWidth: '88%', flexShrink: 1 },
  bubble: { maxWidth: '100%', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 16 },
  imageBubble: { borderRadius: 14, overflow: 'hidden', maxWidth: '100%' },
  file: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  preview: { flex: 1, backgroundColor: '#080808' }, toolbar: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 12, gap: 8 },
  previewContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
});
