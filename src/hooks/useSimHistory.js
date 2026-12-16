import { useEffect, useState } from 'react';
import API from '../api/client';

// Candidate's own scored simulator attempts, newest first.
// GET /api/sim-live/history -> { attempts: [...] }. Failure is silent:
// the journey UI degrades to the countdown and a link, never an error.
export default function useSimHistory(enabled = true) {
  const [attempts, setAttempts] = useState([]);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    API.get('/api/sim-live/history')
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res.data?.attempts) ? res.data.attempts : [];
        setAttempts(list);
      })
      .catch(() => { if (!cancelled) setAttempts([]); })
      .finally(() => { if (!cancelled) setDone(true); });
    return () => { cancelled = true; };
  }, [enabled]);

  return { attempts, loading: !!enabled && !done };
}
