import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api, type SetupStatus } from '@/api';
import SetupPage from '@/pages/SetupPage';

export function SetupGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SetupStatus | null>(null);
  const [checking, setChecking] = useState(true);
  const [failed, setFailed] = useState(false);
  const request = useRef(0);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const check = useCallback(async () => {
    const current = ++request.current;
    setChecking(true);
    setFailed(false);
    try {
      const next = await api.setup.status();
      if (current === request.current) setStatus(next);
    } catch {
      if (current === request.current) setFailed(true);
    } finally {
      if (current === request.current) setChecking(false);
    }
  }, []);

  useEffect(() => {
    void check();
    return () => { request.current++; };
  }, [check]);

  if (status?.completed && pathname !== '/setup') return children;
  if (status && !status.completed && pathname !== '/setup') return <Navigate to="/setup" replace />;
  return <SetupPage status={status} checking={checking} failed={failed} onRetry={check}
    onCompleted={() => {
      setStatus((current) => current && { ...current, completed: true });
      navigate('/', { replace: true });
    }} />;
}
