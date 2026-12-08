import { useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import * as Clipboard from 'expo-clipboard';
import { Clipboard as ClipboardIcon, Info, Pencil, type LucideIcon } from 'lucide-react-native';
import type { Api, Bot, Channel } from './api';
import { Action, Feedback, Field, FormCard, useAction } from './forms';
import { useLabels } from './labels';
import type { Colors } from './theme';

export function ChatMenu({ api, anchor, channel, bot, colors, onBot, onClose, onChanged }: {
  api: Api; anchor: { right: number; bottom: number }; channel: Channel; bot?: Bot;
  colors: Colors; onBot: (bot: Bot) => void; onClose: () => void; onChanged: () => void;
}) {
  const labels = useLabels();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const botId = channel.defaultBotId;
  const currentName = bot?.name ?? channel.name;
  const [name, setName] = useState(currentName);
  const [renaming, setRenaming] = useState(false);
  const action = useAction();
  const renameLabel = botId ? labels.renameBot : labels.renameChannel;
  const menuWidth = Math.min(240, width - insets.left - insets.right - 24);
  const left = Math.min(Math.max(insets.left + 12, anchor.right - menuWidth), width - insets.right - 12 - menuWidth);
  const close = () => { if (!action.busy) onClose(); };

  async function copyId() {
    try {
      if (!await Clipboard.setStringAsync(botId ?? channel.id)) throw new Error();
    } catch {
      Alert.alert(labels.copyError);
      return;
    }
    onClose();
  }

  return (
    <Modal transparent animationType="none" presentationStyle="overFullScreen" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <View style={[styles.fill, renaming && styles.scrim]} accessibilityViewIsModal>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={close} />
        {renaming ? (
          <KeyboardAvoidingView behavior="padding" automaticOffset pointerEvents="box-none" style={styles.center}>
            <View style={styles.dialog}>
              <FormCard title={renameLabel} colors={colors}>
                <Field label={renameLabel} colors={colors} value={name} maxLength={100} editable={!action.busy} onChangeText={setName} />
                <Feedback message={action.error} colors={colors} error />
                <View style={styles.actions}>
                  <Action secondary title={labels.cancel} colors={colors} disabled={action.busy} onPress={close} />
                  <Action title={labels.save} colors={colors} busy={action.busy} disabled={!name.trim() || name.trim() === currentName}
                    onPress={() => void action.run(async () => {
                      await api.renameChannel(channel.id, name.trim(), Boolean(botId));
                      onChanged();
                      onClose();
                    })} />
                </View>
              </FormCard>
            </View>
          </KeyboardAvoidingView>
        ) : (
          <View accessibilityRole="menu" accessibilityLabel={botId ? labels.botMenu : labels.channelMenu}
            style={[styles.menu, { top: anchor.bottom + 6, left, width: menuWidth, backgroundColor: colors.surface, borderColor: colors.border }]}>
            {botId && (
              <MenuItem icon={Info} label={labels.botDetails} colors={colors} onPress={() => {
                onClose();
                onBot(bot ?? { id: botId, name: channel.name, avatarId: channel.avatarIds[0] });
              }} />
            )}
            <MenuItem icon={Pencil} label={renameLabel} colors={colors} onPress={() => setRenaming(true)} />
            <MenuItem icon={ClipboardIcon} label={botId ? labels.copyBotId : labels.copyChannelId} colors={colors} onPress={() => void copyId()} />
          </View>
        )}
      </View>
    </Modal>
  );
}

function MenuItem({ icon: Icon, label, colors, onPress }: {
  icon: LucideIcon; label: string; colors: Colors; onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="menuitem" onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.selected }]}>
      <Icon size={18} color={colors.muted} />
      <Text style={[styles.label, { color: colors.foreground }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scrim: { backgroundColor: '#0009' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20 },
  dialog: { width: '100%', maxWidth: 440 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  menu: { position: 'absolute', padding: 5, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, elevation: 6, boxShadow: '0 6px 18px #0003' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 10, borderRadius: 9 },
  label: { flexShrink: 1, fontSize: 15 },
});
