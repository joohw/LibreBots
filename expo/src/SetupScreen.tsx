import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronDown, ChevronRight } from 'lucide-react-native';
import * as Clipboard from 'expo-clipboard';
import type { Api, SetupProvider, SetupSignIn, SetupStatus } from './api';
import { Action, Choice, Feedback, Field, FormCard, useAction } from './forms';
import { useTranslation, useTranslatedError } from './i18n';
import { useLabels } from './labels';
import { Overlay } from './Overlay';
import type { Colors } from './theme';
import { useForeground, usePolling } from './usePolling';
import { VendorIcon } from './VendorIcon';

type Source = SetupSignIn['agent'] | 'api' | 'openrouter' | 'opencode-go' | 'volcengine';
const sources: Source[] = ['codex', 'claude', 'gemini', 'openrouter', 'opencode-go', 'volcengine', 'api'];
const defaults = {
  openai: { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1' },
  responses: { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1' },
  anthropic: { name: 'Anthropic', baseUrl: 'https://api.anthropic.com' },
  gemini: { name: 'Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta' },
};
const keyLinks = { openrouter: 'https://openrouter.ai/keys', 'opencode-go': 'https://opencode.ai/auth', volcengine: 'https://ark.volcengine.com/region:cn-beijing/apikey' };

export function SetupGate({ api, colors, children, editServer }: { api: Api; colors: Colors; children: ReactNode; editServer: () => void }) {
  const labels = useLabels();
  const foreground = useForeground();
  const status = usePolling(api.setup, 30000, foreground);
  const [completed, setCompleted] = useState(false);
  return completed || status.data?.completed ? children : <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
      <SetupScreen api={api} colors={colors} status={status.data} failed={status.failed}
        retry={status.refresh} onCompleted={() => setCompleted(true)} />
      <Action title={labels.address} colors={colors} onPress={editServer} secondary />
    </ScrollView>
  </SafeAreaView>;
}

export function SetupScreen({ api, colors, status, failed, retry, onCompleted }: {
  api: Api; colors: Colors; status?: SetupStatus; failed?: boolean; retry?: () => void; onCompleted?: () => void;
}) {
  const t = useTranslation();
  const translateError = useTranslatedError();
  const foreground = useForeground();
  const connections = usePolling(api.connections, 30000, foreground && (!onCompleted || Boolean(status)));
  const [adding, setAdding] = useState<Source>();
  const [expanded, setExpanded] = useState<string[]>([]);
  const action = useAction();
  const model = connections.data?.models.find((item) => item.id === status?.verificationModelId)
    ?? connections.data?.models.find((item) => status?.bindings.some((binding) => binding.magpieModelId === item.id))
    ?? connections.data?.models[0];
  const sourceName = (source: Source) => source === 'openrouter' ? 'OpenRouter' : source === 'opencode-go' ? 'OpenCode Go'
    : t(source === 'api' ? 'setup.customApi' : source === 'volcengine' ? 'setup.sourceVolcengine' : source === 'codex' ? 'setup.sourceCodex' : source === 'claude' ? 'setup.sourceClaude' : 'setup.sourceGemini');

  return <>
    <Text style={[styles.title, { color: colors.foreground }]}>{t(onCompleted ? 'setup.title' : 'setup.accountSettings')}</Text>
    <Text style={{ color: colors.muted }}>{t('setup.multipleDescription')}</Text>
    {failed && <Feedback colors={colors} message={t('setup.serverHelp')} error retry={retry} />}
    {onCompleted && !status && !failed && <ActivityIndicator color={colors.primary} />}
    <FormCard title={t('setup.connections')} colors={colors}>
      {!connections.data && !connections.failed && <ActivityIndicator color={colors.primary} />}
      {connections.failed && <Feedback colors={colors} message={t('setup.connectionFailed')} error retry={connections.refresh} />}
      {connections.data?.connections.map((connection) => {
        const models = connections.data!.models.filter((item) => item.providerId === connection.id);
        const open = expanded.includes(connection.id);
        return <View key={connection.id} style={{ gap: 8 }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.connection}
            onPress={() => setExpanded((current) => open ? current.filter((id) => id !== connection.id) : [...current, connection.id])}>
            <VendorIcon vendor={connection.vendor || connection.name} color={colors.foreground} />
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={{ color: colors.foreground, fontWeight: '600' }}>{connection.name}</Text>
              {connection.kind === 'api' ? <Text style={{ color: colors.muted }}>API Key</Text> : connection.accounts.map((account) =>
                <Text key={account.user} style={{ color: colors.muted }}>{account.user}{account.plan ? ` · ${account.plan}` : ''}</Text>)}
            </View>
            <Text style={{ color: colors.muted }}>{t('setup.modelCount', { count: String(models.length) })}</Text>
            {open ? <ChevronDown color={colors.muted} size={16} /> : <ChevronRight color={colors.muted} size={16} />}
          </Pressable>
          {open && (models.length ? models.map((item) => <View key={item.id} style={styles.model}>
            <Text style={{ color: colors.foreground }}>{item.name}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{item.id}</Text>
          </View>) : <Text style={{ color: colors.muted }}>{t('setup.noConnectionModels')}</Text>)}
        </View>;
      })}
      {connections.data?.connections.length === 0 && <Feedback colors={colors} message={t('setup.noConnections')} />}
      {connections.data && <View style={styles.sources}>{sources.map((source) => <Pressable accessibilityRole="button" key={source}
        disabled={action.busy} style={[styles.source, { borderColor: colors.border }]} onPress={() => setAdding(source)}>
        <VendorIcon vendor={source} color={colors.foreground} /><Text style={{ color: colors.foreground }}>{sourceName(source)}</Text>
      </Pressable>)}</View>}
    </FormCard>
    {Boolean(action.error) && <Feedback colors={colors} message={translateError(action.error, 'setup.connectionFailed')} error />}
    <View style={styles.actions}>
      <Action title={t('setup.refreshAccounts')} colors={colors} secondary disabled={action.busy} onPress={() => { retry?.(); connections.refresh(); }} />
      {onCompleted && <Action title={t('setup.complete')} colors={colors} disabled={!model || !status} busy={action.busy}
        onPress={() => void action.run(async () => { const binding = await api.bindModel(model!.id); await api.completeSetup(binding.id); onCompleted(); })} />}
    </View>
    {onCompleted && <Feedback colors={colors} message={t('setup.automaticVerifyNote')} />}
    {adding && <AddConnection key={adding} api={api} colors={colors} source={adding} title={sourceName(adding)}
      onClose={() => setAdding(undefined)} onAdded={() => { setAdding(undefined); connections.refresh(); }} />}
  </>;
}

function AddConnection({ api, colors, source, title, onClose, onAdded }: {
  api: Api; colors: Colors; source: Source; title: string; onClose: () => void; onAdded: () => void;
}) {
  const t = useTranslation();
  const labels = useLabels();
  const errorText = useTranslatedError();
  const keySource = ['api', 'openrouter', 'opencode-go', 'volcengine'].includes(source);
  const [provider, setProvider] = useState<SetupProvider>(() => source === 'api'
    ? { protocol: 'openai', ...defaults.openai, key: '' }
    : { protocol: 'openai', name: source === 'volcengine' ? `${title} · ${t('setup.volcengineApi')}` : title, baseUrl: '', key: '', preset: source as SetupProvider['preset'], ...(source === 'volcengine' ? { region: 'api' as const } : {}) });
  const [flow, setFlow] = useState<SetupSignIn>();
  const [callback, setCallback] = useState('');
  const action = useAction();
  const activeId = useRef<string | undefined>(undefined);
  const alive = useRef(true);
  const start = useCallback(async () => {
    const next = await api.signIn(source as SetupSignIn['agent']);
    if (!alive.current) { void api.cancelSignIn(next.id).catch(() => {}); return; }
    activeId.current = next.id;
    setFlow(next);
  }, [api, source]);
  useEffect(() => {
    alive.current = true;
    if (!keySource) void action.run(start);
    return () => { alive.current = false; if (activeId.current) void api.cancelSignIn(activeId.current).catch(() => {}); };
  }, [start, keySource]);
  const poll = useCallback((signal: AbortSignal) => api.signInStatus(flow!.id, signal), [api, flow?.id]);
  const terminal = flow && ['done', 'failed', 'canceled'].includes(flow.state);
  const progress = usePolling(poll, 2000, useForeground() && Boolean(flow) && !terminal);
  useEffect(() => {
    if (!progress.data || progress.data.id !== flow?.id) return;
    if (progress.data.state === 'done') { activeId.current = undefined; onAdded(); }
    else setFlow(progress.data);
  }, [progress.data]);
  const close = () => { if (!action.busy) onClose(); };
  const openUrl = (url: string) => void Linking.openURL(url).catch(() => Alert.alert(t('setup.connectionFailed')));
  return <Overlay onClose={close}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.dialog}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
        <FormCard title={`${t('setup.addConnection')} · ${title}`} colors={colors}>
          {keySource ? <>
            {!provider.preset && <Choice label={t('setup.protocol')} colors={colors} value={provider.protocol} disabled={action.busy}
              options={[{ value: 'openai', name: 'OpenAI Compatible' }, { value: 'responses', name: 'OpenAI Responses' }, { value: 'anthropic', name: 'Anthropic' }, { value: 'gemini', name: 'Gemini' }]}
              onChange={(protocol) => setProvider({ ...provider, protocol, ...defaults[protocol] })} />}
            {provider.preset === 'volcengine' && <Choice label={t('setup.volcengineService')} colors={colors} value={provider.region ?? 'api'} disabled={action.busy}
              options={(['api', 'coding', 'agent'] as const).map((value) => ({ value, name: t(value === 'api' ? 'setup.volcengineApi' : value === 'coding' ? 'setup.volcengineCoding' : 'setup.volcengineAgent') }))}
              onChange={(region) => setProvider({ ...provider, region, modelId: '', name: `${title} · ${t(region === 'api' ? 'setup.volcengineApi' : region === 'coding' ? 'setup.volcengineCoding' : 'setup.volcengineAgent')}` })} />}
            <Field label={labels.name} colors={colors} value={provider.name} maxLength={100} editable={!action.busy} onChangeText={(name) => setProvider({ ...provider, name })} />
            {!provider.preset && <Field label="Base URL" colors={colors} value={provider.baseUrl} autoCapitalize="none" autoCorrect={false}
              editable={!action.busy} onChangeText={(baseUrl) => setProvider({ ...provider, baseUrl })} />}
            <Field label="API Key" colors={colors} value={provider.key} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="off"
              editable={!action.busy} onChangeText={(key) => setProvider({ ...provider, key })} />
            {provider.preset && <Action title={t('setup.getApiKey')} colors={colors} secondary onPress={() => openUrl(keyLinks[provider.preset!])} />}
            <Field label={t('setup.optionalModel')} colors={colors} value={provider.modelId ?? ''} autoCapitalize="none" autoCorrect={false}
              editable={!action.busy} onChangeText={(modelId) => setProvider({ ...provider, modelId })} />
            <Feedback colors={colors} message={t(provider.preset === 'volcengine' ? 'setup.volcengineModelHint' : 'setup.optionalModelHint')} />
            <Action title={t('setup.addConnection')} colors={colors} busy={action.busy}
              disabled={!provider.name.trim() || !provider.key.trim() || (!provider.preset && !provider.baseUrl.trim())}
              onPress={() => void action.run(async () => { await api.addProvider({ ...provider, modelId: provider.modelId?.trim() || undefined }); setProvider({ ...provider, key: '' }); onAdded(); })} />
          </> : <>
            <Text style={{ color: colors.muted }}>{t(flow?.state === 'failed' ? 'setup.signInFailed' : flow?.state === 'canceled' ? 'setup.signInCancelled' : 'setup.waitingSignIn')}</Text>
            {flow?.url && !terminal && <Action title={t('setup.openAuthorization')} colors={colors} onPress={() => openUrl(flow.url!)} />}
            {flow?.code && <Pressable accessibilityRole="button" onPress={() => void Clipboard.setStringAsync(flow.code!).catch(() => Alert.alert(labels.copyError))}>
              <Text selectable style={{ color: colors.foreground }}>{t('setup.deviceCode')} {flow.code}</Text>
            </Pressable>}
            {(flow?.pasteCallback || flow?.pasteCode) && !terminal && <>
              <Field label={t(flow.pasteCode ? 'setup.authorizationCode' : 'setup.callbackUrl')} colors={colors} value={callback}
                onChangeText={setCallback} autoCapitalize="none" autoCorrect={false} editable={!action.busy} />
              <Feedback colors={colors} message={t(flow.pasteCode ? 'setup.codeHelp' : 'setup.callbackHelp')} />
              <Action title={t('setup.submitAuthorization')} colors={colors} disabled={!callback.trim()} busy={action.busy}
                onPress={() => void action.run(async () => { await api.signInCallback(flow.id, callback.trim()); setCallback(''); })} />
            </>}
            {!flow && !action.busy && <Action title={t('setup.signIn')} colors={colors} onPress={() => void action.run(start)} />}
            {progress.failed && <Feedback colors={colors} message={t('setup.connectionFailed')} error retry={progress.refresh} />}
          </>}
          {Boolean(action.error) && <Feedback colors={colors} message={errorText(action.error, 'setup.connectionFailed')} error />}
          <Action title={labels.cancel} colors={colors} disabled={action.busy} secondary onPress={close} />
        </FormCard>
      </ScrollView>
    </KeyboardAvoidingView>
  </Overlay>;
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, width: '100%', maxWidth: 720, alignSelf: 'center', padding: 20, gap: 16 },
  title: { fontSize: 23, fontWeight: '700' },
  connection: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52 },
  model: { paddingLeft: 34, gap: 3 },
  sources: { gap: 8 },
  source: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, padding: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 },
  dialog: { width: '100%', maxWidth: 520, maxHeight: '94%', borderRadius: 14, overflow: 'hidden' },
});
