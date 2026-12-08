import { useContext, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { Api, Channel, Runtime } from './api';
import { BotAvatar } from './BotAvatar';
import { Action, Choice, Feedback, Field, FormCard, useAction } from './forms';
import { LocaleContext, useLabels } from './labels';
import { Overlay } from './Overlay';
import type { Colors } from './theme';
import { usePolling } from './usePolling';

const runtimes: { value: Runtime; name: string }[] = [
  { value: 'codex', name: 'Codex' }, { value: 'claude_code', name: 'Claude Code' }, { value: 'opencode', name: 'OpenCode' },
];
const presets = Array.from({ length: 12 }, (_, index) => index + 1);

export function CreateBot({ api, colors, onClose, onCreated }: {
  api: Api; colors: Colors; onClose: () => void; onCreated: (channel: Channel) => void;
}) {
  const labels = useLabels();
  const locale = useContext(LocaleContext);
  const [name, setName] = useState('');
  const [runtime, setRuntime] = useState<Runtime>('codex');
  const [model, setModel] = useState('');
  const [avatar, setAvatar] = useState(1);
  const models = usePolling(api.models, 30000, true);
  const action = useAction();
  const close = () => { if (!action.busy) onClose(); };

  return (
    <Overlay onClose={close}>
      <View style={styles.dialog}>
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" bounces={false}>
          <FormCard title={labels.addBot} colors={colors}>
            <Field label={labels.botName} colors={colors} value={name} onChangeText={setName} maxLength={100} />
            <View style={styles.avatars}>
              {presets.map((id) => (
                <Pressable key={id} accessibilityRole="radio" accessibilityLabel={`Bot ${id}`} accessibilityState={{ checked: avatar === id }}
                  onPress={() => setAvatar(id)} style={[styles.avatar, { borderColor: avatar === id ? colors.primary : colors.border }]}>
                  <BotAvatar id={id} size={32} animate={avatar === id} />
                </Pressable>
              ))}
            </View>
            <Choice label={labels.runtime} colors={colors} value={runtime} options={runtimes} onChange={setRuntime} />
            {models.data?.length ? (
              <Choice label={labels.models} colors={colors} value={model} onChange={setModel}
                options={[...(runtime !== 'opencode' ? [{ value: '', name: labels.none }] : []),
                  ...models.data.map((binding) => ({ value: binding.id, name: binding.name }))]} />
            ) : models.failed ? (
              <Feedback message={labels.toolsError} colors={colors} error retry={models.refresh} />
            ) : !models.data ? <ActivityIndicator color={colors.primary} />
              : runtime === 'opencode' && <Feedback message={labels.modelRequired} colors={colors} />}
            <Feedback message={action.error} colors={colors} error />
            <View style={styles.actions}>
              <Action title={labels.cancel} colors={colors} onPress={close} disabled={action.busy} secondary />
              <Action title={labels.addBot} colors={colors} disabled={!name.trim() || (runtime === 'opencode' && !model)}
                busy={action.busy} onPress={() => void action.run(async () => {
                  const bot = await api.createBot({ name: name.trim(), runtimeType: runtime, modelBindingId: model || undefined, avatarId: avatar }, locale);
                  onCreated(bot.defaultChannel);
                })} />
            </View>
          </FormCard>
        </ScrollView>
      </View>
    </Overlay>
  );
}

const styles = StyleSheet.create({
  dialog: { width: '100%', maxWidth: 480, maxHeight: '94%', borderRadius: 14, overflow: 'hidden' },
  avatars: { flexDirection: 'row', gap: 5, flexWrap: 'wrap' },
  avatar: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  actions: { flexDirection: 'row', alignSelf: 'flex-end', gap: 8 },
});
