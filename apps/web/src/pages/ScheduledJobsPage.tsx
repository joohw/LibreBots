import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption as Option } from '@/components/ui/native-select';
import { useI18n } from '@/i18n';
import { api, apiCall, type Channel, type ScheduledJob as Job, type ScheduledJobFields as Fields } from '../api';

type Schedule = Fields['schedule'];
type Run = {
  id: string; scheduledAt: string; agentStatus: 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';
  deliveryStatus: 'waiting' | 'pending' | 'delivered' | 'failed' | 'skipped';
  agentError: string | null; deliveryError: string | null;
};
type Bot = { id: string; name: string; runtimeType: string };
const endpoint = '/scheduled-jobs';

export default function ScheduledJobsPage({ channels }: { channels: Channel[] }) {
  const { t, locale } = useI18n();
  const [jobs, setJobs] = useState<Job[]>();
  const [bots, setBots] = useState<Bot[]>([]);
  const [channelId, setChannelId] = useState('');
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [editing, setEditing] = useState<Job | null>();
  const [kind, setKind] = useState<Schedule['kind']>('once');
  const [history, setHistory] = useState<{ jobId: string; runs: Run[] }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const report = (err: unknown) => setError(err instanceof Error ? err.message : String(err));
  const refresh = async () => setJobs(await api.scheduledJobs.list());

  useEffect(() => {
    void refresh().catch(report);
    void api.bots.list().then(setBots).catch(report);
  }, []);

  useEffect(() => {
    if (!channelId) return;
    let current = true;
    void api.channels.getMembers(channelId).then((ids: string[]) => {
      if (current) setMemberIds(ids);
    }).catch((err: unknown) => { if (current) report(err); });
    return () => { current = false; };
  }, [channelId]);

  function openForm(job: Job | null) {
    setKind(job?.schedule.kind ?? 'once');
    setChannelId('');
    setMemberIds([]);
    setEditing(job);
  }

  async function act(action: () => Promise<void>) {
    setError('');
    setBusy(true);
    try { await action(); } catch (err) { report(err); } finally { setBusy(false); }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const read = (name: string) => String(data.get(name) ?? '').trim();
    const schedule: Schedule = kind === 'once' ? { kind, at: read('schedule') } : { kind, expression: read('schedule') };
    const job = { name: read('name'), prompt: read('prompt'), timezone: read('timezone'), schedule };
    void act(async () => {
      if (editing) {
        const patch: Partial<Fields> = {};
        if (job.name !== editing.name) patch.name = job.name;
        if (job.prompt !== editing.prompt) patch.prompt = job.prompt;
        if (job.timezone !== editing.timezone) patch.timezone = job.timezone;
        const oldSchedule = editing.schedule;
        const unchanged = schedule.kind === 'once'
          ? oldSchedule.kind === 'once' && oldSchedule.at === schedule.at
          : oldSchedule.kind === 'cron' && oldSchedule.expression === schedule.expression;
        if (!unchanged) patch.schedule = schedule;
        if (Object.keys(patch).length) {
          await apiCall(`${endpoint}/${editing.id}`, { method: 'PATCH', body: JSON.stringify(patch) });
        }
      } else {
        await apiCall(endpoint, { method: 'POST', body: JSON.stringify({ target: { channelId, botId: read('bot') }, job }) });
      }
      setEditing(undefined);
      await refresh();
    });
  }

  const format = (value: string, timeZone: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'medium', timeZone }).format(new Date(value));
  const allowedBots = bots.filter((bot) => bot.runtimeType !== 'pi' && memberIds.includes(bot.id));

  return (
    <div>
      <div className="page-header"><h2>{t('schedule.title')}</h2></div>
      <div className="mb-4 flex flex-wrap gap-2">
        <Button disabled={busy} onClick={() => openForm(null)}>{t('schedule.create')}</Button>
        <Button variant="outline" disabled={busy} onClick={() => void act(refresh)}>{t('schedule.refresh')}</Button>
      </div>
      {error && <p className="mb-4 text-destructive" role="alert">{error}</p>}
      {editing !== undefined && <Card className="mb-4 p-4">
        <form key={editing?.id ?? 'new'} className="space-y-3" onSubmit={save}>
          {editing === null && <>
            <label className="block">{t('channels.title')}
              <NativeSelect className="mt-1 w-full" required value={channelId} onChange={(event) => {
                setMemberIds([]);
                setChannelId(event.target.value);
              }}>
                <Option value="" />
                {channels.map((channel) => <Option key={channel.id} value={channel.id}>{channel.name}</Option>)}
              </NativeSelect>
            </label>
            <label className="block">Bot
              <NativeSelect key={channelId} className="mt-1 w-full" name="bot" required>
                <Option value="" />
                {allowedBots.map((bot) => <Option key={bot.id} value={bot.id}>{bot.name}</Option>)}
              </NativeSelect>
            </label>
          </>}
          <label className="block">{t('schedule.name')}<Input name="name" defaultValue={editing?.name} required maxLength={100} /></label>
          <label className="block">{t('schedule.prompt')}
            <textarea className="block w-full rounded-md border bg-background p-2" name="prompt" defaultValue={editing?.prompt}
              rows={3} required maxLength={12000} />
          </label>
          <label className="block">{t('schedule.timezone')}
            <Input name="timezone" defaultValue={editing?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone} required />
          </label>
          <label className="block">{t('schedule.frequency')}
            <NativeSelect className="mt-1 w-full" value={kind} onChange={(event) => setKind(event.target.value === 'once' ? 'once' : 'cron')}>
              <Option value="once">{t('schedule.once')}</Option>
              <Option value="cron">{t('schedule.cron')}</Option>
            </NativeSelect>
          </label>
          <label className="block">{t(kind === 'once' ? 'schedule.timestamp' : 'schedule.expression')}
            <Input key={kind} name="schedule" required placeholder={kind === 'once' ? '2027-01-01T09:00:00+08:00' : '0 9 * * 1-5'}
              defaultValue={editing?.schedule.kind === 'once' && kind === 'once' ? editing.schedule.at
                : editing?.schedule.kind === 'cron' && kind === 'cron' ? editing.schedule.expression : ''} />
          </label>
          <div className="flex gap-2">
            <Button disabled={busy || (editing === null && !allowedBots.length)} type="submit">{t('common.save')}</Button>
            <Button disabled={busy} type="button" variant="outline" onClick={() => setEditing(undefined)}>{t('common.cancel')}</Button>
          </div>
        </form>
      </Card>}
      {!jobs && !error && <p>{t('schedule.loading')}</p>}
      {jobs?.length === 0 && <p>{t('schedule.empty')}</p>}
      <div className="space-y-3">
        {jobs?.map((job) => <Card className="gap-2 p-4" key={job.id}>
          <h3 className="font-semibold">{job.name}</h3>
          <p className="text-sm text-muted-foreground">
            {bots.find(({ id }) => id === job.botId)?.name ?? job.botId} · {channels.find(({ id }) => id === job.channelId)?.name ?? job.channelId}
          </p>
          <p className="text-sm">{t(`schedule.status.${job.state}`)} · {job.timezone}
            {job.state === 'active' && job.nextRunAt && ` · ${format(job.nextRunAt, job.timezone)}`}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" disabled={busy} onClick={() => openForm(job)}>{t('schedule.edit')}</Button>
            {job.state !== 'completed' && <Button variant="outline" size="sm" disabled={busy} onClick={() => void act(async () => {
              await api.scheduledJobs.setEnabled(job.id, job.state === 'paused');
              await refresh();
            })}>{t(job.state === 'paused' ? 'schedule.resume' : 'schedule.pause')}</Button>}
            <Button variant="outline" size="sm" disabled={busy} onClick={() => void act(async () => {
              setHistory({ jobId: job.id, runs: await apiCall(`${endpoint}/${job.id}/runs`) });
            })}>{t('schedule.history')}</Button>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => {
              if (!window.confirm(t('schedule.confirmRemove', { name: job.name }))) return;
              void act(async () => {
                await apiCall(`${endpoint}/${job.id}`, { method: 'DELETE' });
                if (editing?.id === job.id) setEditing(undefined);
                await refresh();
              });
            }}>{t('schedule.remove')}</Button>
          </div>
          {history?.jobId === job.id && <ul className="space-y-2 pt-2 text-sm">
            {history.runs.length === 0 && <li>{t('schedule.noRuns')}</li>}
            {history.runs.map((run) => <li key={run.id}>
              <time dateTime={run.scheduledAt}>{format(run.scheduledAt, job.timezone)}</time>
              <div>{t('schedule.agent')} · {t(`schedule.status.${run.agentStatus}`)} {run.agentError}</div>
              <div>{t('schedule.delivery')} · {t(`schedule.status.${run.deliveryStatus}`)} {run.deliveryError}</div>
            </li>)}
          </ul>}
        </Card>)}
      </div>
    </div>
  );
}
