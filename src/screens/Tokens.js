import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ArrowLeft,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react-native';
import { C, R, T } from '../theme';
import { Card, IconButton, Tap, Text, TextInput, Button, s } from '../ui';
import { formatDecimals, short } from '../tx/format';
import * as Erc20 from '../rpc/erc20';

const { loadCustomTokens, saveCustomToken, fetchErc20Balances, fetchTokenMeta } = Erc20;

function fmtUnits(raw, decimals = 18) {
  if (raw == null) return '0';
  try {
    const strRaw = typeof raw === 'bigint' ? raw.toString() : String(raw).trim();
    if (!strRaw) return '0';
    const big = /^0x[0-9a-fA-F]+$/.test(strRaw) ? BigInt(strRaw) : BigInt(strRaw);
    const dec = Math.max(0, Math.min(36, Number(decimals ?? 18)));
    if (dec === 0) return big.toString();
    const base = 10n ** BigInt(dec);
    const whole = big / base;
    const frac = String(big % base).padStart(dec, '0');
    return formatDecimals(`${whole.toString()}.${frac}`, 4);
  } catch {
    return '0';
  }
}

async function removeCustomTokenSafe(networkId, address, tokenAddress) {
  if (typeof Erc20.removeCustomToken === 'function') {
    return Erc20.removeCustomToken(networkId, address, tokenAddress);
  }
  if (typeof Erc20.deleteCustomToken === 'function') {
    return Erc20.deleteCustomToken(networkId, address, tokenAddress);
  }
  const target = String(tokenAddress || '').toLowerCase();
  const keys = [
    `vaultly:custom_tokens:${networkId}:${String(address || '').toLowerCase()}`,
    `sisihin:custom_tokens:${networkId}:${String(address || '').toLowerCase()}`,
    `erc20:${networkId}:${String(address || '').toLowerCase()}`,
  ];
  for (const key of keys) {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const filtered = parsed.filter(item => String(item?.address || '').toLowerCase() !== target);
        if (filtered.length !== parsed.length) {
          await AsyncStorage.setItem(key, JSON.stringify(filtered));
          return;
        }
      }
    } catch {
      // Abaikan entri non-JSON
    }
  }
  const list = await loadCustomTokens(networkId, address);
  if (Array.isArray(list) && typeof Erc20.saveCustomTokens === 'function') {
    await Erc20.saveCustomTokens(
      networkId,
      address,
      list.filter(item => String(item?.address || '').toLowerCase() !== target)
    );
  }
}

export default function Tokens({
  network,
  address,
  onBack,
  onSend,
  onReceive,
  onOpenSwap,
}) {
  const [tokens, setTokens] = useState([]);
  const [balances, setBalances] = useState({});
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [contractInput, setContractInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [removingAddr, setRemovingAddr] = useState('');

  const refresh = useCallback(async () => {
    if (!network?.id || !address) {
      setTokens([]);
      setBalances({});
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const list = await loadCustomTokens(network.id, address);
      const safeList = Array.isArray(list) ? list : [];
      setTokens(safeList);
      if (safeList.length > 0) {
        const bals = await fetchErc20Balances(network, safeList, address);
        setBalances(bals && typeof bals === 'object' ? bals : {});
      } else {
        setBalances({});
      }
    } catch (e) {
      setErrorMsg(e?.message || 'Failed to load tokens.');
    } finally {
      setLoading(false);
    }
  }, [network, address]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleImport = async () => {
    const addr = contractInput.trim();
    if (!/^0x[0-9a-fA-F]{40}$/.test(addr)) {
      setErrorMsg('Enter a valid ERC-20 contract address.');
      return;
    }
    setErrorMsg('');
    try {
      const meta = await fetchTokenMeta(network, addr);
      const item = {
        address: addr,
        symbol: meta?.symbol || 'ERC20',
        name: meta?.name || 'Token',
        decimals: Number(meta?.decimals ?? 18),
      };
      await saveCustomToken(network.id, address, item);
      setContractInput('');
      setAdding(false);
      await refresh();
    } catch (e) {
      setErrorMsg(e?.message || 'Failed to import token.');
    }
  };

  const confirmRemove = token => {
    const addr = String(token?.address || '');
    if (!addr || !network?.id || !address) return;
    Alert.alert(
      'Hapus token',
      `Hapus ${token.symbol || 'token'} (${short(addr)}) dari daftar?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: async () => {
            setRemovingAddr(addr.toLowerCase());
            setErrorMsg('');
            try {
              await removeCustomTokenSafe(network.id, address, addr);
              await refresh();
            } catch (e) {
              setErrorMsg(e?.message || 'Failed to remove token.');
            } finally {
              setRemovingAddr('');
            }
          },
        },
      ]
    );
  };

  const quickActions = [
    {
      key: 'send',
      label: 'Send',
      icon: ArrowUpRight,
      onPress: () => onSend?.(),
    },
    {
      key: 'swap',
      label: 'Swap',
      icon: ArrowLeftRight,
      onPress: () => onOpenSwap?.(),
    },
    {
      key: 'receive',
      label: 'Receive',
      icon: ArrowDownLeft,
      onPress: () => onReceive?.(),
    },
  ];

  return (
    <View style={{ gap: 14 }}>
      <View style={[s.row, { borderBottomWidth: 0, justifyContent: 'space-between', paddingVertical: 2 }]}>
        <IconButton icon={ArrowLeft} label="Back" onPress={onBack} />
        <Text style={T.h2}>Tokens</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <IconButton icon={RefreshCw} label="Refresh tokens" onPress={refresh} />
          <IconButton
            icon={Plus}
            label="Import token"
            onPress={() => {
              setErrorMsg('');
              setAdding(v => !v);
            }}
          />
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        {quickActions.map(act => {
          const Icon = act.icon;
          return (
            <Tap
              key={act.key}
              onPress={act.onPress}
              style={{
                flex: 1,
                minHeight: 62,
                borderRadius: R.tile,
                backgroundColor: C.soft,
                borderWidth: 1,
                borderColor: C.line,
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <Icon size={18} color={C.text} />
              <Text style={T.btn}>{act.label}</Text>
            </Tap>
          );
        })}
      </View>

      {adding && (
        <Card style={{ gap: 10 }}>
          <Text style={[T.btn, { color: C.text }]}>Import ERC-20 Token</Text>
          <TextInput
            value={contractInput}
            onChangeText={setContractInput}
            placeholder="0x... contract address"
            placeholderTextColor={C.sub}
            autoCapitalize="none"
            style={{ color: C.text }}
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button
              secondary
              title="Cancel"
              onPress={() => setAdding(false)}
              style={{ flex: 1 }}
            />
            <Button
              title="Import"
              onPress={handleImport}
              style={{ flex: 1 }}
            />
          </View>
        </Card>
      )}

      {!!errorMsg && (
        <Text style={[T.body, { color: C.fail }]}>{errorMsg}</Text>
      )}

      <Card style={{ paddingVertical: 2 }}>
        {tokens.length === 0 && !loading ? (
          <Text style={[T.body, { paddingVertical: 16, textAlign: 'center' }]}>
            No tokens on this network.
          </Text>
        ) : (
          tokens.map((t, idx) => {
            const key = String(t.address || '').toLowerCase();
            const bal = balances[key] ?? t.balance;
            const isRemoving = removingAddr === key;
            return (
              <View
                key={key || idx}
                style={[
                  s.row,
                  {
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    borderBottomWidth: idx === tokens.length - 1 ? 0 : 1,
                  },
                ]}
              >
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={[T.btn, { color: C.text }]} numberOfLines={1}>
                    {t.symbol}
                  </Text>
                  <Text
                    style={[T.micro, { textTransform: 'none', letterSpacing: 0, color: C.sub }]}
                    numberOfLines={1}
                  >
                    {`${t.name || 'ERC-20'} · ${short(t.address)}`}
                  </Text>
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                  <Text style={[T.data, { color: C.text, textAlign: 'right' }]} numberOfLines={1}>
                    {loading && bal == null ? '...' : `${fmtUnits(bal, t.decimals)} ${t.symbol}`}
                  </Text>
                  <Tap
                    onPress={() => confirmRemove(t)}
                    disabled={isRemoving}
                    accessibilityLabel={`Hapus ${t.symbol || 'token'}`}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: R.tile,
                      borderWidth: 1,
                      borderColor: C.line,
                      backgroundColor: C.soft,
                      alignItems: 'center',
                      justifyContent: 'center',
                      opacity: isRemoving ? 0.5 : 1,
                    }}
                  >
                    {isRemoving ? (
                      <ActivityIndicator size="small" color={C.fail} />
                    ) : (
                      <Trash2 size={15} color={C.fail} />
                    )}
                  </Tap>
                </View>
              </View>
            );
          })
        )}

        {loading && (
          <View style={{ paddingVertical: 12, alignItems: 'center' }}>
            <ActivityIndicator size="small" color={C.accent} />
          </View>
        )}
      </Card>
    </View>
  );
}