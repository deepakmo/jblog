import { useCallback, useEffect, useRef, useState } from 'react';
import { roomsApi } from './api.js';

/**
 * Keep a room's state fresh by asking the server every `interval` ms
 * (paused while the tab is hidden, refreshed as soon as it's visible again).
 */
export function useRoom(code, token, interval = 2500) {
  const [room, setRoom] = useState(null);
  const [error, setError] = useState(null);
  const tokenRef = useRef(token);
  tokenRef.current = token;

  const refresh = useCallback(async () => {
    if (!code) return;
    try {
      const usedToken = tokenRef.current;
      const r = await roomsApi.get(code, usedToken);
      // Remember which token this answer was for: right after joining, an older
      // guest answer must not be mistaken for "this player was removed".
      if (usedToken === tokenRef.current) setRoom({ ...r, fetchedWith: usedToken ?? null });
      setError(null);
    } catch (e) {
      setError(e);
    }
  }, [code]);

  useEffect(() => {
    if (!code) return undefined;
    let stopped = false;
    let timer;
    const tick = async () => {
      if (!document.hidden) await refresh();
      if (!stopped) timer = setTimeout(tick, interval);
    };
    tick();
    const onVisible = () => !document.hidden && refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [code, interval, refresh, token]);

  return { room, setRoom, error, refresh };
}
