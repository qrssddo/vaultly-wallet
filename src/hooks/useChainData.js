import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createRpc } from '../rpc/client';

const SWITCH_DELAY_MS = 100;

export function useChainData(network, address) {
  const netId = network?.id ?? 'unknown';
  const rpcUrl = network?.rpcUrl ?? '';
  const opStack = network?.opStack ? 1 : 0;
  const rpcKey = `${netId}:${rpcUrl}:${opStack}`;
  const key = `${netId}:${rpcUrl}:${address || ''}`;
  const networkRef = useRef(network);
  networkRef.current = network;
  const rpc = useMemo(() => createRpc(networkRef.current), [rpcKey]);

  const latest = useRef(0);
  const inFlight = useRef(null);
  const cacheRef = useRef(new Map());
  const [state, setState] = useState({
    key: '',
    data: null,
    loading: true,
    error: null,
  });

  const runFetch = useCallback(async (id, targetKey, targetAddress, targetRpc) => {
    try {
      const promise = targetRpc.getOverview(targetAddress);
      inFlight.current = { key: targetKey, promise };
      const data = await promise;
      if (inFlight.current?.promise === promise) inFlight.current = null;
      if (id !== latest.current) return;
      cacheRef.current.set(targetKey, data);
      setState({ key: targetKey, data, loading: false, error: null });
    } catch (e) {
      if (inFlight.current?.key === targetKey) inFlight.current = null;
      if (id !== latest.current) return;
      const cached = cacheRef.current.get(targetKey) ?? null;
      setState({
        key: targetKey,
        data: cached,
        loading: false,
        error: e?.message || 'Could not reach the RPC. Check your connection or endpoint.',
      });
    }
  }, []);

  const refresh = useCallback(() => {
    const id = ++latest.current;
    const cached = cacheRef.current.get(key) ?? null;
    setState((s) => ({
      key,
      data: s.key === key ? (s.data ?? cached) : cached,
      loading: true,
      error: null,
    }));
    if (inFlight.current?.key === key) {
      inFlight.current.promise
        .then((data) => {
          if (id !== latest.current) return;
          cacheRef.current.set(key, data);
          setState({ key, data, loading: false, error: null });
        })
        .catch(() => runFetch(id, key, address, rpc));
      return;
    }
    runFetch(id, key, address, rpc);
  }, [key, address, rpc, runFetch]);

  useEffect(() => {
    const id = ++latest.current;
    const cached = cacheRef.current.get(key) ?? null;
    setState((s) => ({
      key,
      data: s.key === key ? (s.data ?? cached) : cached,
      loading: true,
      error: null,
    }));

    const timer = setTimeout(() => {
      runFetch(id, key, address, rpc);
    }, SWITCH_DELAY_MS);

    return () => {
      clearTimeout(timer);
      latest.current++;
    };
  }, [key, address, rpc, runFetch]);

  const cachedNow = cacheRef.current.get(key) ?? null;
  const view =
    state.key === key
      ? state
      : { key, data: cachedNow, loading: true, error: null };

  return { ...view, refresh };
}