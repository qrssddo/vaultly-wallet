import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { ArrowLeft, Check, Copy, Pencil, Plus, RotateCw, Search, Trash2 } from 'lucide-react-native';
import { C, T, R } from '../theme';
import { Text, TextInput, Tap, Button, Card, IconButton, s } from '../ui';
import { buildNetwork, NETWORKS, PRIMARY } from '../rpc/networks';
import { createRpc } from '../rpc/client';
import { fromUnits } from '../tx/format';

const MAX = 5; // batas ukuran SecureStore

const Field = p => (
  <TextInput
    autoCapitalize="none"
    autoCorrect={false}
    placeholderTextColor={C.sub}
    {...p}
    style={[
      T.data,
      {
        minHeight: p.multiline ? 96 : 50,
        borderWidth: 1,
        borderColor: C.line,
        borderRadius: R.tile,
        paddingHorizontal: 12,
        backgroundColor: C.soft,
      },
      p.style,
    ]}
  />
);

function formatBalance6(raw) {
  const str = String(raw ?? '').trim();
  if (!str) return '0';
  const [intPart, fracPart] = str.split('.');
  if (!fracPart) return intPart || '0';
  const trimmed = fracPart.slice(0, 6).replace(/0+$/, '');
  return trimmed ? `${intPart || '0'}.${trimmed}` : intPart || '0';
}

function toChainNum(net) {
  const raw = net?.chainId ?? net?.id;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

function getBalanceLabel(network, balances) {
  if (!network) return '—';
  const sym = network.symbol || 'ETH';
  const chainNum = toChainNum(network);

  if (Array.isArray(balances)) {
    const found = balances.find(
      b => b && (b.id === network.id || (chainNum != null && toChainNum(b) === chainNum))
    );
    if (found && found.balance != null) {
      return `${formatBalance6(fromUnits(found.balance))} ${found.symbol || sym}`;
    }
  } else if (balances && typeof balances === 'object') {
    const hit =
      balances[network.id] ||
      (chainNum != null ? balances[String(chainNum)] || balances[chainNum] : null);
    if (hit && typeof hit === 'object' && hit.balance != null) {
      return `${formatBalance6(fromUnits(hit.balance))} ${hit.symbol || sym}`;
    }
    if (typeof hit === 'string' || typeof hit === 'number') {
      return `${formatBalance6(fromUnits(hit))} ${sym}`;
    }
  }
  return '—';
}

function getRpcBadge(probe) {
  if (!probe || probe.status === 'checking') {
    return { label: 'PING...', color: C.sub };
  }
  if (probe.status === 'error') {
    return { label: 'ERR', color: C.fail };
  }
  const ms = Number(probe.ms ?? 0);
  if (ms >= 1500) {
    return { label: `SLOW · ${ms}ms`, color: C.wait };
  }
  return { label: `OK · ${ms}ms`, color: C.ok };
}

export default function Networks({
  extra = [],
  setExtra,
  pendingIds = [],
  networks = NETWORKS,
  balances,
  onRefreshBalances,
  activeNetwork,
  onSelectNetwork,
  onBack,
}) {
  const [query, setQuery] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [editingChainId, setEditingChainId] = useState(null);
  const [form, setForm] = useState({ chainId: '', name: '', rpcUrl: '', explorer: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [probes, setProbes] = useState({});

  const baseList = useMemo(
    () => (Array.isArray(networks) && networks.length ? networks : NETWORKS),
    [networks]
  );

  const probeAll = useCallback(async () => {
    const initial = {};
    baseList.forEach(n => {
      const key = toChainNum(n) ?? n?.id;
      if (key != null) initial[key] = { status: 'checking' };
    });
    setProbes(prev => ({ ...prev, ...initial }));

    await Promise.all(
      baseList.map(async n => {
        const key = toChainNum(n) ?? n?.id;
        if (key == null) return;
        const start = Date.now();
        try {
          await createRpc(n).use(c => c.getBlockNumber());
          setProbes(prev => ({ ...prev, [key]: { status: 'ok', ms: Date.now() - start } }));
        } catch {
          setProbes(prev => ({ ...prev, [key]: { status: 'error', ms: Date.now() - start } }));
        }
      })
    );
  }, [baseList]);

  useEffect(() => {
    setQuery('');
    setError('');
    probeAll();
  }, [activeNetwork?.id, probeAll]);

  const set = key => value => setForm(f => ({ ...f, [key]: value }));

  const resetForm = () => {
    setEditingChainId(null);
    setForm({ chainId: '', name: '', rpcUrl: '', explorer: '' });
    setShowAdd(false);
  };

  const openAddForm = () => {
    setError('');
    setEditingChainId(null);
    setForm({ chainId: '', name: '', rpcUrl: '', explorer: '' });
    setShowAdd(true);
  };

  const run = async fn => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e?.message || 'Operation failed.');
    }
    setBusy(false);
  };

  const startEdit = net => {
    const chainNum = toChainNum(net);
    setEditingChainId(chainNum);
    setForm({
      chainId: String(chainNum ?? ''),
      name: net?.name || '',
      rpcUrl: net?.rpcUrl || '',
      explorer: net?.explorer || net?.chain?.blockExplorers?.default?.url || '',
    });
    setError('');
    setShowAdd(true);
  };

  const startDuplicate = net => {
    setEditingChainId(null);
    setForm({
      chainId: '',
      name: net?.name ? `${net.name} Copy` : '',
      rpcUrl: net?.rpcUrl || '',
      explorer: net?.explorer || net?.chain?.blockExplorers?.default?.url || '',
    });
    setError('');
    setShowAdd(true);
  };

  const saveNetwork = () =>
    run(async () => {
      const built = buildNetwork(form);
      const targetChain = Number(built.id);
      const isEditing = editingChainId != null;

      if (!isEditing) {
        if (extra.some(n => toChainNum(n) === targetChain)) {
          throw new Error('This network has already been added.');
        }
        if (extra.length >= MAX) {
          throw new Error('Remove a network before adding another.');
        }
      } else if (
        targetChain !== editingChainId &&
        extra.some(n => toChainNum(n) === targetChain)
      ) {
        throw new Error('Another custom network already uses this chain ID.');
      }

      const start = Date.now();
      await createRpc(built).use(c => c.getChainId());
      setProbes(prev => ({ ...prev, [targetChain]: { status: 'ok', ms: Date.now() - start } }));

      const nextEntry = {
        chainId: targetChain,
        name: built.name,
        rpcUrl: built.rpcUrl,
        explorer: form.explorer.trim(),
      };

      const nextExtra = isEditing
        ? extra.map(x => (toChainNum(x) === editingChainId ? nextEntry : x))
        : [...extra, nextEntry];

      await setExtra?.(nextExtra);
      resetForm();
      onRefreshBalances?.();
    });

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return baseList;
    return baseList.filter(n => {
      const name = String(n?.name || '').toLowerCase();
      const sym = String(n?.symbol || '').toLowerCase();
      const chainNum = toChainNum(n);
      const chainStr = chainNum != null ? String(chainNum) : String(n?.id || '').toLowerCase();
      return name.includes(q) || sym.includes(q) || chainStr.includes(q);
    });
  }, [baseList, query]);

  const activeChainNum = toChainNum(activeNetwork);
  const activeBalance = getBalanceLabel(activeNetwork, balances);

  const handleRefreshAll = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      onRefreshBalances?.();
      await probeAll();
    } catch (e) {
      setError(e?.message || 'Refresh failed.');
    }
    setBusy(false);
  };

  return (
    <View style={{ gap: 14 }}>
      <View style={[s.row, { borderBottomWidth: 0, minHeight: 48, justifyContent: 'space-between' }]}>
        <IconButton icon={ArrowLeft} label="Back" onPress={onBack} />
        <Text style={T.h2}>Networks</Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <IconButton icon={RotateCw} label="Refresh balances and RPC" onPress={handleRefreshAll} />
          <IconButton icon={Plus} label="Add testnet" onPress={openAddForm} />
        </View>
      </View>

      <Card style={{ gap: 4 }}>
        <Text style={T.micro}>ACTIVE NETWORK</Text>
        <Text style={T.h1} numberOfLines={1}>
          {activeNetwork?.name || '—'}
        </Text>
        <Text style={T.micro}>
          {activeBalance} · Chain {activeChainNum ?? '—'}
        </Text>
      </Card>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          minHeight: 48,
          borderWidth: 1,
          borderColor: C.line,
          borderRadius: R.tile,
          paddingHorizontal: 12,
          backgroundColor: C.surface,
        }}
      >
        <Search size={18} color={C.sub} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search network or chain ID"
          autoCapitalize="none"
          autoCorrect={false}
          style={[T.data, { flex: 1, paddingVertical: 10 }]}
        />
      </View>

      {showAdd && (
        <Card style={{ gap: 10 }}>
          <Text style={T.h2}>{editingChainId != null ? 'Edit testnet' : 'Add testnet'}</Text>
          <Field value={form.chainId} onChangeText={set('chainId')} placeholder="Chain ID" keyboardType="number-pad" />
          <Field value={form.name} onChangeText={set('name')} placeholder="Name (optional)" maxLength={24} />
          <Field value={form.rpcUrl} onChangeText={set('rpcUrl')} placeholder="RPC URL (https://...)" />
          <Field value={form.explorer} onChangeText={set('explorer')} placeholder="Explorer URL (optional)" />
          <Button
            title={editingChainId != null ? 'Test and save' : 'Test and add'}
            disabled={busy || !form.chainId || !form.rpcUrl}
            onPress={saveNetwork}
          />
          <Button secondary title="Cancel" disabled={busy} onPress={resetForm} />
          <Text style={T.micro}>Online history is only available for Sepolia and Base Sepolia.</Text>
        </Card>
      )}

      <Card style={{ paddingVertical: 2 }}>
        {list.length === 0 ? (
          <Text style={[T.body, { paddingVertical: 16 }]}>No matching networks.</Text>
        ) : (
          list.map((n, idx) => {
            const chainNum = toChainNum(n);
            const isActive =
              n?.id === activeNetwork?.id ||
              (chainNum != null && activeChainNum != null && chainNum === activeChainNum);
            const isCustom = chainNum != null && extra.some(x => toChainNum(x) === chainNum);
            const canManageCustom = isCustom && chainNum != null && !PRIMARY.includes(chainNum);
            const pending =
              pendingIds.includes(n?.id) || (chainNum != null && pendingIds.includes(chainNum));
            const badge = getRpcBadge(probes[chainNum ?? n?.id]);

            return (
              <View
                key={n?.id ?? `${chainNum ?? 'net'}-${idx}`}
                style={[s.row, { justifyContent: 'space-between', alignItems: 'center' }]}
              >
                <Tap
                  onPress={() => {
                    onSelectNetwork?.(n);
                    onBack?.();
                  }}
                  style={{ flex: 1, paddingVertical: 10, gap: 2, minWidth: 0 }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text raw style={T.btn} numberOfLines={1}>
                      {n?.name || 'Network'}
                    </Text>
                    {isActive && <Check size={16} color={C.accent} />}
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={T.micro}>{`${n?.symbol || 'ETH'} · ${chainNum ?? ''}`}</Text>
                    <Text style={[T.micro, { color: badge.color }]}>{badge.label}</Text>
                  </View>
                </Tap>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={T.data}>{getBalanceLabel(n, balances)}</Text>
                  {canManageCustom && (
                    <>
                      <Tap
                        disabled={busy}
                        onPress={() => startEdit(n)}
                        style={{ minHeight: 40, minWidth: 34, alignItems: 'center', justifyContent: 'center' }}
                        accessibilityLabel={`Edit ${n?.name || 'network'}`}
                      >
                        <Pencil size={15} color={C.text} />
                      </Tap>
                      <Tap
                        disabled={busy || extra.length >= MAX}
                        onPress={() => startDuplicate(n)}
                        style={{ minHeight: 40, minWidth: 34, alignItems: 'center', justifyContent: 'center' }}
                        accessibilityLabel={`Duplicate ${n?.name || 'network'}`}
                      >
                        <Copy size={15} color={C.sub} />
                      </Tap>
                      <Tap
                        disabled={busy || pending}
                        onPress={() =>
                          run(async () => {
                            await setExtra?.(extra.filter(x => toChainNum(x) !== chainNum));
                            onRefreshBalances?.();
                          })
                        }
                        style={{ minHeight: 40, minWidth: 34, alignItems: 'center', justifyContent: 'center' }}
                        accessibilityLabel={`Remove ${n?.name || 'network'}`}
                      >
                        <Trash2 size={15} color={C.fail} />
                      </Tap>
                    </>
                  )}
                </View>
              </View>
            );
          })
        )}
      </Card>

      {busy && <ActivityIndicator color={C.accent} />}
      {!!error && <Text style={[T.body, { color: C.fail }]}>{error}</Text>}
    </View>
  );
}