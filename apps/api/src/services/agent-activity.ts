type Activity = { phase: 'thinking' | 'tool'; since: number };
type Listener = (snapshot: string) => void;

export class AgentActivity {
  private active = new Map<string, Activity>();
  private listeners = new Set<Listener>();
  private work = new Map<string, { turns: number; tools: number; toolPulse?: NodeJS.Timeout }>();

  subscribe(listener: Listener) {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => { this.listeners.delete(listener); };
  }

  start(botId: string, kind: 'turns' | 'tools') {
    const progress = this.work.get(botId) ?? { turns: 0, tools: 0 };
    this.work.set(botId, progress);
    progress[kind]++;
    // Keep short tool calls visible without delaying their results.
    if (kind === 'tools') {
      clearTimeout(progress.toolPulse);
      progress.toolPulse = setTimeout(() => {
        progress.toolPulse = undefined;
        this.refresh(botId);
      }, 800);
    }
    this.refresh(botId);
    return () => {
      progress[kind]--;
      this.refresh(botId);
    };
  }

  private refresh(botId: string) {
    const progress = this.work.get(botId);
    const phase = progress?.tools || progress?.toolPulse ? 'tool' : progress?.turns ? 'thinking' : undefined;
    if (!phase) this.work.delete(botId);
    if (this.active.get(botId)?.phase === phase) return;
    if (phase) this.active.set(botId, { phase, since: Date.now() });
    else this.active.delete(botId);
    const snapshot = this.snapshot();
    for (const listener of this.listeners) listener(snapshot);
  }

  private snapshot() {
    return JSON.stringify(Object.fromEntries(this.active));
  }
}
