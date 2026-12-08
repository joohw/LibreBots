import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

type AgentActivity = { phase: 'thinking' | 'tool'; since: number };
type Snapshot = Record<string, AgentActivity>;
const activityContext = createContext<Snapshot>({});

export function AgentActivityProvider({ children }: { children: ReactNode }) {
  const [activity, setActivity] = useState<Snapshot>({});
  useEffect(() => {
    const stream = new EventSource('/api/agent-activity');
    stream.onmessage = (event) => setActivity(JSON.parse(event.data) as Snapshot);
    stream.onerror = () => setActivity({});
    return () => stream.close();
  }, []);

  return <activityContext.Provider value={activity}>{children}</activityContext.Provider>;
}

export function useAgentActivity(botId?: string | null) {
  const activity = useContext(activityContext);
  return botId ? activity[botId] : undefined;
}
