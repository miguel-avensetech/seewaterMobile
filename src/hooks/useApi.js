import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';

/**
 * Loads data with a fetcher function and exposes loading / refreshing / error states.
 * - Refetches when the screen regains focus.
 * - `pollMs` refreshes silently while the screen is focused and the app is active.
 */
export function useApi(fetcher, deps = [], { pollMs, enabled = true } = {}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(enabled);
  const [refreshing, setRefreshing] = useState(false);
  const mounted = useRef(true);
  const fetchRef = useRef(fetcher);
  fetchRef.current = fetcher;

  const load = useCallback(
    async ({ mode = 'initial' } = {}) => {
      if (!enabled) return;
      if (mode === 'refresh') setRefreshing(true);
      if (mode === 'initial') setLoading(true);
      try {
        const json = await fetchRef.current();
        if (!mounted.current) return;
        setData(json);
        setError(null);
      } catch (err) {
        if (mounted.current) setError(err);
      } finally {
        if (mounted.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enabled, ...deps],
  );

  useEffect(() => {
    mounted.current = true;
    load();
    return () => {
      mounted.current = false;
    };
  }, [load]);

  // Silent refresh on refocus and on an interval while focused.
  const first = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (first.current) first.current = false;
      else load({ mode: 'silent' });
      if (!pollMs) return undefined;
      const id = setInterval(() => {
        if (AppState.currentState === 'active') load({ mode: 'silent' });
      }, pollMs);
      return () => clearInterval(id);
    }, [load, pollMs]),
  );

  return {
    data,
    setData,
    error,
    loading: loading && !data,
    refreshing,
    refresh: () => load({ mode: 'refresh' }),
    reload: () => load({ mode: 'silent' }),
  };
}
