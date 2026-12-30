import { useState, useRef, useEffect, useCallback } from 'react';
import { pollReceipt } from '../tx/send';
import { NETWORKS } from '../rpc/networks';
import { readCache, writeCache, historyKey } from '../storage/cache';

const same = (a, b) => a.hash === b.hash && a.chainId === b.chainId;

const serializeForCache = (value) =>
  JSON.stringify(value, (_, v) => (typeof v === 'bigint' ? v.toString() : v));

// Polling terikat ke chainId + hash milik transaksi, bukan jaringan yang sedang dipilih
export function useTransactions(address, resolve) {
  const [txs, setTxs] = useState([]);
  const alive = useRef(true);
  const busy = useRef(new Set());
  const net = useRef(resolve);
  const lastSaved = useRef(new Map());
  net.current = resolve;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const patch = (tx, change) =>
    setTxs((list) => list.map((t) => (same(t, tx) ? { ...t, ...change } : t)));

  const watch = useCallback(async (tx) => {
    const id = tx.chainId + ':' + tx.hash;
    if (busy.current.has(id)) return;
    busy.current.add(id);
    patch(tx, { stalled: false });
    const status = await pollReceipt(net.current(tx.chainId), tx.hash, () => alive.current);
    busy.current.delete(id);
    patch(tx, status ? { status, note: null } : { stalled: true });
  }, []);

  const add = useCallback(
    (tx) => {
      setTxs((list) => [tx, ...list]);
      watch(tx);
    },
    [watch]
  );

  const stop = useCallback(() => {
    alive.current = false;
    busy.current.clear();
  }, []);

  useEffect(() => {
    if (!address) return;
    let cancelled = false;
    alive.current = true;
    Promise.all(NETWORKS.map((n) => readCache(historyKey('local', n.id, address)))).then(
      (groups) => {
        if (cancelled) return;
        const saved = groups.flatMap((g) => g || []);
        setTxs((list) => [...list, ...saved.filter((s) => !list.some((t) => same(t, s)))]);
        saved.filter((t) => t.status === 'pending').forEach(watch);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [address, watch]);

  useEffect(() => {
    if (!txs.length) return;
    const timer = setTimeout(() => {
      const groups = {};
      txs.forEach((t) => (groups[historyKey('local', t.chainId, t.from)] ||= []).push(t));
      Object.entries(groups).forEach(([k, v]) => {
        const serialized = serializeForCache(v);
        if (lastSaved.current.get(k) === serialized) return;
        lastSaved.current.set(k, serialized);
        writeCache(k, JSON.parse(serialized));
      });
    }, 200);
    return () => clearTimeout(timer);
  }, [txs]);

  return { txs, add, watch, stop };
}