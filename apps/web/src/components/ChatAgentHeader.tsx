import { BotAvatar } from '@/components/BotAvatar';
import { ChatDetailPanel } from '@/components/ChatDetailPanel';
import { AgentModelSettings } from '@/components/AgentModelSettings';
import { WorkspaceDesktop } from '@/components/WorkspaceDesktop';
import { translateError, useI18n } from '@/i18n';
import { api, type ScheduledJob } from '@/api';
import { ChevronRight, Clock3 } from 'lucide-react';
import { Dialog, Switch } from 'radix-ui';
import { useEffect, useState } from 'react';

type ChatAgent = { id: string; name: string; avatarId: number };

function AgentRoutines({ botId, channelId }: { botId: string; channelId: string }) {
  const { t, locale } = useI18n();
  const [jobs, setJobs] = useState<ScheduledJob[]>();
  const [error, setError] = useState<Error>();
  const [pending, setPending] = useState<string>();

  useEffect(() => {
    let current = true;
    void api.scheduledJobs.list().then((items) => {
      if (current) setJobs(items.filter((job) => job.botId === botId && job.channelId === channelId));
    }).catch((reason: unknown) => {
      if (current) setError(reason instanceof Error ? reason : new Error(String(reason)));
    });
    return () => { current = false; };
  }, [botId, channelId]);

  async function setEnabled(job: ScheduledJob, enabled: boolean) {
    setPending(job.id);
    setError(undefined);
    try {
      const updated = await api.scheduledJobs.setEnabled(job.id, enabled);
      setJobs((current) => current?.map((item) => item.id === updated.id ? updated : item));
    } catch (reason) {
      setError(reason instanceof Error ? reason : new Error(String(reason)));
    } finally {
      setPending(undefined);
    }
  }

  return (
    <section>
      <h3 className="px-2 text-xs font-medium text-muted-foreground">{t('chat.agentRoutines')}</h3>
      {error && (
        <p className="mt-2 px-2 text-sm text-destructive" role="alert">
          {translateError(t, jobs ? 'schedule.updateError' : 'schedule.loadError', error)}
        </p>
      )}
      {!jobs ? !error && (
        <p className="mt-2 text-sm text-muted-foreground" role="status">{t('schedule.loading')}</p>
      ) : jobs.length === 0 ? (
        <p className="mt-2 rounded-xl border bg-muted/35 px-3 py-2.5 text-sm text-muted-foreground">{t('chat.agentRoutinesEmpty')}</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {jobs.map((job) => (
            <li key={job.id} className="flex min-h-15 items-center gap-3 rounded-xl border bg-muted/45 px-3 py-2.5">
              <Clock3 aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="wrap-anywhere text-sm font-medium leading-5">{job.name}</p>
                <p className="wrap-anywhere text-xs leading-4 text-muted-foreground">
                  {t(job.schedule.kind === 'once' ? 'schedule.once' : 'schedule.cron')}
                  {job.state === 'active' && job.nextRunAt ? (
                    <> · <time dateTime={job.nextRunAt}>{new Intl.DateTimeFormat(locale, {
                      month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short', timeZone: job.timezone
                    }).format(new Date(job.nextRunAt))}</time></>
                  ) : <> · {t(`schedule.status.${job.state}`)}</>}
                </p>
              </div>
              {job.state !== 'completed' && (
                <Switch.Root checked={job.state === 'active'} disabled={pending !== undefined}
                  aria-label={job.name} aria-busy={pending === job.id}
                  onCheckedChange={(enabled) => void setEnabled(job, enabled)}
                  className="relative h-5 w-9 shrink-0 rounded-full bg-muted-foreground/35 outline-none transition-colors before:absolute before:-inset-y-2 before:inset-x-0 before:content-[''] focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-60 data-[state=checked]:bg-amber-700 motion-reduce:transition-none">
                  <Switch.Thumb className="block size-4 translate-x-0.5 rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-[18px] motion-reduce:transition-none" />
                </Switch.Root>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function ChatAgentHeader({ agents, channelId }: { agents: ChatAgent[]; channelId: string }) {
  if (agents.length === 0) return null;

  return (
    <header className="chat-agent-header">
      <div className="chat-agent-lane">
        <WorkspaceDesktop />
        {agents.map((agent) => (
          <Dialog.Root key={agent.id}>
            <Dialog.Trigger className="chat-agent-trigger">
              <BotAvatar id={agent.avatarId} botId={agent.id} className="chat-agent-avatar" />
              <span>{agent.name}</span>
              <ChevronRight className="chat-agent-chevron" aria-hidden="true" />
            </Dialog.Trigger>
            <ChatDetailPanel title={agent.name} profile
              avatar={<BotAvatar id={agent.avatarId} botId={agent.id} className="size-14 shrink-0" />}>
              <AgentModelSettings botId={agent.id} />
              <AgentRoutines botId={agent.id} channelId={channelId} />
            </ChatDetailPanel>
          </Dialog.Root>
        ))}
      </div>
    </header>
  );
}
