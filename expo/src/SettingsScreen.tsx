import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, ChevronRight, Clock, Globe, Hash, Languages, Palette, SlidersHorizontal } from 'lucide-react-native';
import type { Api, Bot, Channel, Job, JobFields, JobRun } from './api';
import { Action, Choice, Feedback, Field, FormCard, useAction } from './forms';
import { FloatingHeader } from './FloatingHeader';
import { type Locale, useLabels } from './labels';
import { Overlay } from './Overlay';
import type { Preferences } from './preferences';
import type { Accent, Appearance, Colors } from './theme';
import { IconButton } from './ui';
import { usePolling } from './usePolling';
import { useTranslation } from './i18n';
import { SetupScreen } from './SetupScreen';

export type SettingsPage = 'menu' | 'channels' | 'jobs' | 'models' | 'language' | 'appearance';

export function SettingsScreen({ api, channels, bots, host, page, openPage, back, editServer, openChannel, refreshChannels,
  preferences, onPreference, colors }: {
  api: Api; channels: Channel[]; bots: Bot[]; host: string;
  back: () => void; editServer: () => void;
  refreshChannels: () => void; preferences: Preferences;
  onPreference: (preferences: Preferences) => void; colors: Colors;
} & (
  | { page: 'menu'; openPage: (page: Exclude<SettingsPage, 'menu'>) => void; openChannel?: never }
  | { page: Exclude<SettingsPage, 'menu'>; openPage?: never; openChannel: (channel: Channel) => void }
)) {
  const labels = useLabels();
  const sections = [
    { key: 'channels', title: labels.channels, icon: Hash },
    { key: 'jobs', title: labels.jobs, icon: Clock },
    { key: 'models', title: labels.models, icon: SlidersHorizontal },
    { key: 'language', title: labels.language, icon: Languages },
    { key: 'appearance', title: labels.appearance, icon: Palette },
  ] as const;
  const title = sections.find(({ key }) => key === page)?.title ?? labels.settings;

  return (
    <KeyboardAvoidingView style={[styles.screen, { backgroundColor: colors.background }]} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <SafeAreaView style={styles.screen} edges={['left', 'right', 'bottom']}>
        <FloatingHeader background={colors.background} style={styles.header} header={<>
          <IconButton label={page === 'menu' ? labels.back : labels.backToSettings} colors={colors} onPress={back}><ChevronLeft size={22} color={colors.foreground} /></IconButton>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground }]}>{title}</Text>
        </>}>
          {(paddingTop) => (
            <ScrollView keyboardShouldPersistTaps="handled" style={styles.screen} contentInsetAdjustmentBehavior="never"
              contentContainerStyle={[styles.content, { paddingTop }]}>
              {page === 'menu' && (
                <FormCard colors={colors}>
                  {sections.map(({ key, title: name, icon: Icon }) => (
                    <MenuRow key={key} name={name} colors={colors} onPress={() => openPage(key)} icon={<Icon size={20} color={colors.muted} />} />
                  ))}
                  <MenuRow name={labels.address} detail={host} colors={colors} onPress={editServer} icon={<Globe size={20} color={colors.muted} />} />
                </FormCard>
              )}
              {page === 'channels' && <ChannelSettings api={api} channels={channels} bots={bots} colors={colors} open={openChannel} refresh={refreshChannels} />}
              {page === 'jobs' && <JobSettings api={api} channels={channels} bots={bots} colors={colors} />}
              {page === 'models' && <ModelSettings api={api} colors={colors} />}
              {page === 'language' && (
                <FormCard colors={colors}>
                  <Choice<Locale> label={labels.language} value={preferences.locale} colors={colors}
                    options={[{ value: 'zh-CN', name: '简体中文' }, { value: 'en', name: 'English' }]}
                    onChange={(locale) => onPreference({ ...preferences, locale })} />
                </FormCard>
              )}
              {page === 'appearance' && (
                <FormCard colors={colors}>
                  <Choice<Appearance> label={labels.appearance} value={preferences.appearance} colors={colors}
                    options={(['system', 'dark', 'light'] as const).map((value) => ({ value, name: labels[value] }))}
                    onChange={(appearance) => onPreference({ ...preferences, appearance })} />
                  <Choice<Accent> label={labels.accent} value={preferences.accent} colors={colors}
                    options={(['neutral', 'blue', 'violet', 'green'] as const).map((value) => ({ value, name: labels[value] }))}
                    onChange={(accent) => onPreference({ ...preferences, accent })} />
                </FormCard>
              )}
            </ScrollView>
          )}
        </FloatingHeader>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

function MenuRow({ name, detail, icon, colors, onPress }: {
  name: string; detail?: string; icon?: ReactNode; colors: Colors; onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.selected : colors.surface }]}>
      {icon}
      <View style={styles.screen}>
        <Text style={{ color: colors.foreground, fontWeight: '600' }}>{name}</Text>
        {!!detail && <Text numberOfLines={1} style={{ color: colors.muted }}>{detail}</Text>}
      </View>
      <ChevronRight size={17} color={colors.muted} />
    </Pressable>
  );
}

function ModelSettings({ api, colors }: { api: Api; colors: Colors }) {
  const labels = useLabels();
  const t = useTranslation();
  const models = usePolling(api.catalog, 30000, true);
  const [name, setName] = useState('');
  const [model, setModel] = useState('');
  const action = useAction();
  return (
    <>
      <SetupScreen api={api} colors={colors} />
      <FormCard title={labels.addModel} colors={colors}>
        <Field label={labels.name} colors={colors} value={name} onChangeText={setName} />
        <Field label={labels.modelId} colors={colors} value={model} onChangeText={setModel} autoCapitalize="none" />
        <Action title={labels.save} colors={colors} disabled={!name.trim() || !model.trim()} busy={action.busy}
          onPress={() => void action.run(async () => {
            await api.createModel(name.trim(), model.trim());
            setName('');
            setModel('');
            models.refresh();
          })} />
        <Feedback colors={colors} message={action.error} error />
      </FormCard>
      <FormCard title={labels.models} colors={colors}>
        {models.data?.catalogUnavailable && <Feedback message={t('models.catalogUnavailable')} colors={colors} />}
        {models.failed ? <Feedback message={labels.toolsError} colors={colors} error retry={models.refresh} />
          : !models.data ? <ActivityIndicator color={colors.primary} />
            : models.data.options.length ? models.data.options.map((model) => (
              <View key={model.id}>
                <Text style={{ color: colors.foreground, fontWeight: '600' }}>{model.name}</Text>
                <Text style={{ color: colors.muted }}>{model.magpieModelId}</Text>
              </View>
            )) : <Feedback message={labels.noModels} colors={colors} />}
      </FormCard>
    </>
  );
}

function ChannelSettings({ api, channels, bots, colors, open, refresh }: {
  api: Api; channels: Channel[]; bots: Bot[]; colors: Colors; open: (channel: Channel) => void; refresh: () => void;
}) {
  const labels = useLabels();
  const [name, setName] = useState('');
  const [includeUser, setIncludeUser] = useState(true);
  const [target, setTarget] = useState('');
  const [botId, setBotId] = useState('');
  const action = useAction();
  const groups = channels.filter((channel) => !channel.defaultBotId);
  const currentGroup = groups.find(({ id }) => id === target);
  const available = bots.filter(({ id }) => !currentGroup?.avatarBotIds?.includes(id));
  return (
    <>
      <FormCard title={labels.newChannel} colors={colors}>
        <Field label={labels.name} colors={colors} value={name} onChangeText={setName} maxLength={100} />
        <View style={styles.row}>
          <Text style={[styles.screen, { color: colors.foreground }]}>{labels.includeUser}</Text>
          <Switch accessibilityLabel={labels.includeUser} value={includeUser} onValueChange={setIncludeUser} />
        </View>
        <Action title={labels.save} colors={colors} disabled={!name.trim()} busy={action.busy}
          onPress={() => void action.run(async () => {
            const channel = await api.createChannel(name.trim(), includeUser);
            refresh();
            open(channel);
          })} />
      </FormCard>
      {!!groups.length && (
        <FormCard title={labels.addMember} colors={colors}>
          <Choice label={labels.channel} colors={colors} value={target}
            options={groups.map(({ id, name }) => ({ value: id, name }))}
            onChange={(value) => { setTarget(value); setBotId(''); }} />
          {!!currentGroup && (
            <Choice label={labels.bot} colors={colors} value={botId} onChange={setBotId}
              options={available.map(({ id, name }) => ({ value: id, name }))} />
          )}
          <Action title={labels.addMember} colors={colors} disabled={!target || !botId || action.busy}
            onPress={() => void action.run(async () => {
              const { channel } = await api.addMember(target, botId);
              refresh();
              open(channel);
            })} />
        </FormCard>
      )}
      <Feedback colors={colors} message={action.error} error />
      <FormCard title={labels.channels} colors={colors}>
        {channels.map((channel) => <MenuRow key={channel.id} name={channel.name} colors={colors} onPress={() => open(channel)} />)}
        {!channels.length && <Feedback message={labels.noChannels} colors={colors} />}
      </FormCard>
    </>
  );
}

function JobSettings({ api, channels, bots, colors }: { api: Api; channels: Channel[]; bots: Bot[]; colors: Colors }) {
  const labels = useLabels();
  const jobs = usePolling(api.jobs, 10000, true);
  const [editor, setEditor] = useState<Job | null>();
  const [history, setHistory] = useState<JobRun[]>();
  const action = useAction();

  function remove(job: Job) {
    Alert.alert(labels.removeJob, job.name, [
      { text: labels.cancel, style: 'cancel' },
      { text: labels.removeJob, style: 'destructive', onPress: () => void action.run(async () => {
        await api.removeJob(job.id);
        jobs.refresh();
      }) },
    ]);
  }

  return (
    <>
      <Action title={labels.newJob} colors={colors} onPress={() => setEditor(null)} />
      <Feedback colors={colors} message={action.error} error />
      {jobs.failed ? <Feedback message={labels.toolsError} colors={colors} error retry={jobs.refresh} />
        : !jobs.data ? <ActivityIndicator color={colors.primary} />
          : !jobs.data.length && <Feedback message={labels.noJobs} colors={colors} />}
      {jobs.data?.map((job) => (
        <FormCard key={job.id} title={job.name} colors={colors}>
          <Text style={{ color: colors.muted }}>{job.nextRunAt ? new Date(job.nextRunAt).toLocaleString() : job.state}</Text>
          <View style={styles.actions}>
            {(job.state === 'active' || job.state === 'paused') && (
              <Action title={job.state === 'paused' ? labels.resume : labels.pause} colors={colors} secondary disabled={action.busy}
                onPress={() => void action.run(async () => {
                  await api.setJobEnabled(job.id, job.state === 'paused');
                  jobs.refresh();
                })} />
            )}
            <Action title={labels.editJob} colors={colors} secondary onPress={() => setEditor(job)} />
            <Action title={labels.history} colors={colors} secondary disabled={action.busy}
              onPress={() => void action.run(async () => setHistory(await api.jobRuns(job.id)))} />
            <Action title={labels.removeJob} colors={colors} secondary disabled={action.busy} onPress={() => remove(job)} />
          </View>
        </FormCard>
      ))}
      {editor !== undefined && <JobEditor job={editor} api={api} channels={channels} bots={bots} colors={colors}
        onClose={() => setEditor(undefined)} onSaved={() => { setEditor(undefined); jobs.refresh(); }} />}
      {!!history && (
        <Overlay onClose={() => setHistory(undefined)}>
          <View style={styles.dialog}>
            <ScrollView>
              <FormCard title={labels.history} colors={colors}>
                {history.length ? history.map((run) => (
                  <View key={run.id}>
                    <Text style={{ color: colors.foreground }}>{new Date(run.scheduledAt).toLocaleString()} · {run.agentStatus} / {run.deliveryStatus}</Text>
                    {!!(run.agentError || run.deliveryError) && <Text style={{ color: colors.danger }}>{run.agentError ?? run.deliveryError}</Text>}
                  </View>
                )) : <Feedback colors={colors} message={labels.noRuns} />}
                <Action title={labels.cancel} colors={colors} secondary onPress={() => setHistory(undefined)} />
              </FormCard>
            </ScrollView>
          </View>
        </Overlay>
      )}
    </>
  );
}

function JobEditor({ job, api, channels, bots, colors, onClose, onSaved }: {
  job: Job | null; api: Api; channels: Channel[]; bots: Bot[]; colors: Colors;
  onClose: () => void; onSaved: () => void;
}) {
  const labels = useLabels();
  const [name, setName] = useState(job?.name ?? '');
  const [prompt, setPrompt] = useState(job?.prompt ?? '');
  const [timezone, setTimezone] = useState(job?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC');
  const [kind, setKind] = useState<'once' | 'cron'>(job?.schedule.kind ?? 'once');
  const [once, setOnce] = useState(job?.schedule.kind === 'once' ? job.schedule.at : '');
  const [cron, setCron] = useState(job?.schedule.kind === 'cron' ? job.schedule.expression : '');
  const [channelId, setChannelId] = useState('');
  const [botId, setBotId] = useState('');
  const action = useAction();
  const members = channels.find(({ id }) => id === channelId)?.avatarBotIds ?? [];
  const canSave = name.trim() && prompt.trim() && timezone.trim() && (kind === 'once' ? once.trim() : cron.trim())
    && (job || (channelId && botId));
  const close = () => { if (!action.busy) onClose(); };

  return (
    <Overlay onClose={close}>
      <View style={styles.dialog}>
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          <FormCard title={job ? labels.editJob : labels.newJob} colors={colors}>
            {!job && (
              <>
                <Choice label={labels.channel} colors={colors} value={channelId}
                  options={channels.map(({ id, name }) => ({ value: id, name }))}
                  onChange={(value) => { setChannelId(value); setBotId(''); }} />
                <Choice label={labels.bot} colors={colors} value={botId} onChange={setBotId}
                  options={bots.filter(({ id }) => members.includes(id)).map(({ id, name }) => ({ value: id, name }))} />
              </>
            )}
            <Field label={labels.name} colors={colors} value={name} onChangeText={setName} />
            <Field label={labels.prompt} colors={colors} value={prompt} onChangeText={setPrompt} multiline />
            <Field label={labels.timezone} colors={colors} value={timezone} onChangeText={setTimezone} autoCapitalize="none" />
            <Choice<'once' | 'cron'> label={labels.jobs} colors={colors} value={kind} onChange={setKind}
              options={[{ value: 'once', name: labels.once }, { value: 'cron', name: labels.cron }]} />
            {kind === 'once' ? <Field label={labels.startTime} colors={colors} value={once} onChangeText={setOnce} placeholder="2027-01-01T09:00" />
              : <Field label={labels.cronExpression} colors={colors} value={cron} onChangeText={setCron} placeholder="0 9 * * 1-5" />}
            <Feedback colors={colors} message={action.error} error />
            <View style={styles.actions}>
              <Action title={labels.cancel} colors={colors} secondary disabled={action.busy} onPress={close} />
              <Action title={labels.save} colors={colors} disabled={!canSave} busy={action.busy} onPress={() => void action.run(async () => {
                const schedule: JobFields['schedule'] = kind === 'once' ? { kind, at: once.trim() } : { kind, expression: cron.trim() };
                const fields = { name: name.trim(), prompt: prompt.trim(), timezone: timezone.trim(), schedule };
                if (job) {
                  const patch: Partial<JobFields> = {};
                  if (job.name !== fields.name) patch.name = fields.name;
                  if (job.prompt !== fields.prompt) patch.prompt = fields.prompt;
                  if (job.timezone !== fields.timezone) patch.timezone = fields.timezone;
                  const sameSchedule = schedule.kind === 'once'
                    ? job.schedule.kind === 'once' && job.schedule.at === schedule.at
                    : job.schedule.kind === 'cron' && job.schedule.expression === schedule.expression;
                  if (!sameSchedule) patch.schedule = schedule;
                  if (Object.keys(patch).length) await api.updateJob(job.id, patch);
                } else await api.createJob(channelId, botId, fields);
                onSaved();
              })} />
            </View>
          </FormCard>
        </ScrollView>
      </View>
    </Overlay>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 12 },
  title: { fontSize: 19, fontWeight: '700' },
  content: { paddingHorizontal: 12, paddingBottom: 12, gap: 12, width: '100%', maxWidth: 720, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 8, borderRadius: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  dialog: { width: '100%', maxWidth: 520, maxHeight: '94%', borderRadius: 14, overflow: 'hidden' },
});
