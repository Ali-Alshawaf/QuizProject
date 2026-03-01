import { useState, useEffect, useRef, useCallback } from 'react';

export function useCountdown(initialSeconds: number | null, onExpire: () => void) {
  const [remaining, setRemaining] = useState<number | null>(initialSeconds);
  const [isRunning, setIsRunning] = useState(true);
  const ref = useRef(onExpire);
  ref.current = onExpire;

  useEffect(() => {
    if (remaining === null || !isRunning) return;
    if (remaining <= 0) { ref.current(); return; }
    const id = setInterval(() => setRemaining(r => (r ?? 1) - 1), 1000);
    return () => clearInterval(id);
  }, [remaining, isRunning]);

  return {
    remaining,
    pause:  useCallback(() => setIsRunning(false), []),
    resume: useCallback(() => setIsRunning(true),  []),
    reset:  useCallback(() => { setRemaining(initialSeconds); setIsRunning(true); }, [initialSeconds]),
  };
}
