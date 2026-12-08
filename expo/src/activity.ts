import { useEffect, useState } from 'react';
import { fetch as expoFetch } from 'expo/fetch';

export type Phase = 'thinking' | 'tool';
export type Activity = Record<string, { phase: Phase; since: number }>;

export function useActivity(url: string, foreground: boolean) {
  const [snapshot, setSnapshot] = useState<Activity>({});

  useEffect(() => {
    if (!foreground) {
      setSnapshot({});
      return;
    }
    const controller = new AbortController();
    let retry: ReturnType<typeof setTimeout>;

    async function connect() {
      try {
        const response = await expoFetch(url, { signal: controller.signal, headers: { Accept: 'text/event-stream' } });
        if (!response.ok || !response.body) throw new Error('Activity stream unavailable');
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        try {
          while (!controller.signal.aborted) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const records = buffer.split(/\r?\n\r?\n/);
            buffer = records.pop() ?? '';
            for (const record of records) {
              const payload = record.split(/\r?\n/).find((line) => line.startsWith('data:'));
              if (payload && !controller.signal.aborted) setSnapshot(JSON.parse(payload.slice(5)) as Activity);
            }
          }
        } finally {
          reader.releaseLock();
        }
      } finally {
        if (!controller.signal.aborted) {
          setSnapshot({});
          retry = setTimeout(() => void connect().catch(() => {}), 3000);
        }
      }
    }

    void connect().catch(() => {});
    return () => {
      controller.abort();
      clearTimeout(retry);
    };
  }, [url, foreground]);

  return snapshot;
}
