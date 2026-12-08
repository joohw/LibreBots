import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

export function useForeground() {
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setForeground(state === 'active'));
    setForeground(AppState.currentState === 'active');
    return () => subscription.remove();
  }, []);
  return foreground;
}

export function usePolling<T>(load: (signal: AbortSignal) => Promise<T>, interval: number, foreground: boolean) {
  const [data, setData] = useState<T>();
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((current) => current + 1), []);

  useEffect(() => {
    if (!foreground) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;

    async function poll() {
      try {
        const result = await load(controller.signal);
        if (!controller.signal.aborted) {
          setData(result);
          setFailed(false);
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(poll, interval);
      }
    }

    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [load, interval, foreground, revision]);

  return { data, failed, refresh };
}
