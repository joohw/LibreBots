import { useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { AtSign, ArrowUp, Paperclip, X } from 'lucide-react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import type { Bot, OutgoingMessage } from './api';
import type { ChannelDraft } from './DraftStore';
import { useLabels } from './labels';
import { Overlay } from './Overlay';
import type { Colors } from './theme';
import { IconButton } from './ui';

const mb = 1024 * 1024;

export function Composer({ draftStore, members, colors, onSend }: {
  draftStore: ChannelDraft;
  members: Bot[]; colors: Colors; onSend: (message: OutgoingMessage) => Promise<void>;
}) {
  const labels = useLabels();
  const { text: draft, recipients, files, sending: busy } = useSyncExternalStore(draftStore.subscribe, draftStore.getSnapshot);
  const [choosing, setChoosing] = useState(false);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState('');
  const hasContent = Boolean(draft.trim() || files.length || recipients.length);

  async function addFiles() {
    setPicking(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
      if (result.canceled) return;
      const candidates = [...files, ...result.assets];
      const sizes = candidates.map((file) => file.size ?? new File(file.uri).size);
      if (candidates.length > 6 || sizes.some((size) => size <= 0 || size > 6 * mb)
        || sizes.reduce((total, size) => total + size, 0) > 12 * mb) {
        Alert.alert(labels.attachmentLimit);
        return;
      }
      draftStore.update({ files: candidates });
    } catch {
      Alert.alert(labels.attachmentError);
    } finally {
      setPicking(false);
    }
  }

  async function send() {
    if (draftStore.getSnapshot().sending || !hasContent || picking) return;
    draftStore.update({ sending: true });
    setError('');
    try {
      const parts: OutgoingMessage['parts'] = [];
      for (const recipient of recipients) {
        parts.push({ type: 'mention', id: recipient.id }, { type: 'text', text: ' ' });
      }
      if (draft) parts.push({ type: 'text', text: draft });
      files.forEach((_, index) => parts.push({ type: 'attachment', index }));
      const attachments = await Promise.all(files.map(async (file) => ({
        name: file.name.slice(0, 255), data: await new File(file.uri).base64(),
      })));
      await onSend({ content: '', parts, attachments });
      draftStore.clear();
    } catch (failure) {
      setError(failure instanceof Error ? `${labels.sendError} · ${failure.message}` : labels.sendError);
      draftStore.update({ sending: false });
    }
  }

  return (
    <View pointerEvents="box-none" style={styles.footer}>
      <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        {!!(recipients.length || files.length) && (
          <ScrollView horizontal keyboardShouldPersistTaps="always" contentContainerStyle={styles.chips}>
            {recipients.map((bot) => (
              <Pressable key={bot.id} disabled={busy} onPress={() => draftStore.update({ recipients: recipients.filter(({ id }) => id !== bot.id) })}
                accessibilityRole="button" accessibilityLabel={`@${bot.name}`} style={[styles.chip, { backgroundColor: colors.selected }]}>
                <Text style={{ color: colors.foreground }}>@{bot.name}</Text><X size={14} color={colors.muted} />
              </Pressable>
            ))}
            {files.map((file, index) => (
              <Pressable key={`${file.uri}-${index}`} disabled={busy || picking} onPress={() => draftStore.update({ files: files.filter((_, position) => index !== position) })}
                accessibilityRole="button" accessibilityLabel={`${labels.remove}: ${file.name}`} style={[styles.chip, { backgroundColor: colors.selected }]}>
                <Text numberOfLines={1} style={{ color: colors.foreground, maxWidth: 130 }}>{file.name}</Text><X size={14} color={colors.muted} />
              </Pressable>
            ))}
          </ScrollView>
        )}
        <TextInput accessibilityLabel={labels.message} placeholder={labels.message} placeholderTextColor={colors.muted}
          multiline value={draft} onChangeText={(text) => draftStore.update({ text })} editable={!busy} maxLength={10000}
          style={[styles.input, { color: colors.foreground }]} />
        <View style={styles.controls}>
          <IconButton label={labels.attach} colors={colors} disabled={busy || picking} onPress={() => void addFiles()}>
            <Paperclip size={18} color={colors.foreground} />
          </IconButton>
          {members.length > 0 && (
            <IconButton label={labels.mention} colors={colors} disabled={busy} onPress={() => setChoosing(true)}>
              <AtSign size={18} color={colors.foreground} />
            </IconButton>
          )}
          <View style={styles.spacer} />
          <IconButton label={labels.send} colors={colors} filled disabled={busy || picking || !hasContent} onPress={() => void send()}>
            {busy ? <ActivityIndicator color={colors.background} /> : <ArrowUp size={21} color={colors.background} />}
          </IconButton>
        </View>
      </View>
      {error ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
      <Overlay visible={choosing} onClose={() => setChoosing(false)}>
          <View style={[styles.menu, { backgroundColor: colors.surface, borderColor: colors.border }]} accessibilityViewIsModal>
            <Text accessibilityRole="header" style={[styles.menuTitle, { color: colors.foreground }]}>{labels.mention}</Text>
            {[{ id: 'everyone', name: labels.everyone }, ...members].map((bot) => (
              <Pressable key={bot.id} accessibilityRole="button"
                style={({ pressed }) => [styles.menuRow, pressed && { backgroundColor: colors.selected }]}
                onPress={() => {
                  if (!recipients.some(({ id }) => id === bot.id)) draftStore.update({ recipients: [...recipients, bot] });
                  setChoosing(false);
                }}>
                <Text style={{ color: colors.foreground }}>@{bot.name}</Text>
              </Pressable>
            ))}
            <Pressable accessibilityRole="button" style={styles.menuRow} onPress={() => setChoosing(false)}>
              <Text style={{ color: colors.muted }}>{labels.cancel}</Text>
            </Pressable>
          </View>
      </Overlay>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { flexShrink: 0, alignItems: 'center', paddingHorizontal: 12, paddingTop: 6 },
  card: { width: '100%', maxWidth: 704, borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, paddingVertical: 5, paddingHorizontal: 8 },
  input: { fontSize: 16, minHeight: 44, maxHeight: 120, paddingHorizontal: 8, paddingVertical: 9, textAlignVertical: 'top' },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  spacer: { flex: 1 },
  chips: { flexDirection: 'row', gap: 6, padding: 4 },
  chip: { borderRadius: 10, flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 40, paddingHorizontal: 8 },
  error: { fontSize: 13, paddingTop: 4 },
  menu: { width: '100%', maxWidth: 400, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 8 },
  menuTitle: { fontSize: 16, fontWeight: '600', padding: 10 },
  menuRow: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 8 },
});
