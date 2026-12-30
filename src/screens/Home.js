import React, { useState, useEffect, useCallback } from 'react';
import { View } from 'react-native';
import {
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  ScanLine,
  Settings as SettingsIcon,
  Lock,
  Copy,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  Coins,
} from 'lucide-react-native';
import * as Clipboard from 'expo-clipboard';
import { C, T, R } from '../theme';
import { Card, Tap, Text, Status, s } from '../ui';
import { fmtBalance, formatDecimals, short } from '../tx/format';
import { loadCustomTokens, fetchErc20Balances } from '../rpc/erc20';
import { getChainSwapConfig } from '../tx/swap';

function fmtTokenUnits(raw, decimals = 18) {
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
    return formatDecimals(`${whole.toString()}.${frac}`, 4, { keepTrailingZeros: false });
  } catch {
    return '0';
  }
}

function toBigIntOrZero(val) {
  try {
    if (typeof val === 'bigint') return val;
    if (val === null || val === undefined || val === '') return 0n;
    const str = String(val).trim();
    if (/^0x[0-9a-fA-F]+$/.test(str)) return BigInt(str);
    return BigInt(str);
  } catch {
    return 0n;
  }
}

function formatLabeledAmount(label, fallbackWei, prefix, symbol) {
  const raw = label ?? (fallbackWei > 0n ? `${prefix}${fmtBalance(fallbackWei, 18, 4)} ${symbol}` : `0 ${symbol}`);
  const match = String(raw).trim().match(/^([+-]?)\s*([0-9]+(?:[.,][0-9]+)?)(?:\s+(.*))?$/);
  if (!match) return String(raw);
  const num = formatDecimals(match[2], 4, { keepTrailingZeros: false });
  const sign = num === '0' ? '' : (match[1] || prefix || '');
  const sym = (match[3] || symbol || 'ETH').trim();
  return `${sign}${num} ${sym}`;
}

function describeHistoryTx(t, network, address) {
  const chainId = Number(network?.chainId ?? network?.id);
  const cfg = getChainSwapConfig(chainId) || {};
  const toLow = String(t?.to || '').toLowerCase();
  const fromLow = String(t?.from || '').toLowerCase();
  const addrLow = String(address || '').toLowerCase();
  const val = toBigIntOrZero(t?.value);

  const isWeth = Boolean(cfg.weth && toLow === String(cfg.weth).toLowerCase());
  const isRouter = Boolean(cfg.router && toLow === String(cfg.router).toLowerCase());

  if (t?.mode === 'wrap' || (isWeth && val > 0n && t?.type !== 'send')) {
    return { title: 'Wrap ETH → WETH', prefix: '-', label: t?.amountOutLabel || t?.amountLabel };
  }
  if (t?.mode === 'unwrap') {
    return { title: 'Unwrap WETH → ETH', prefix: '+', label: t?.amountOutLabel || t?.amountLabel };
  }
  if (t?.type === 'swap' || t?.mode === 'router' || isRouter) {
    const pair = t?.fromSymbol && t?.toSymbol ? `${t.fromSymbol} → ${t.toSymbol}` : 'Swap';
    return { title: pair, prefix: '', label: t?.receivedLabel || t?.amountOutLabel };
  }
  if (t?.direction === 'in' || (addrLow && toLow === addrLow && fromLow && fromLow !== addrLow)) {
    return { title: `Received ${short(t?.from || t?.to)}`, prefix: '+', label: t?.amountLabel };
  }
  if (t?.tokenSymbol) {
    return { title: `Sent ${t.tokenSymbol}`, prefix: '-', label: t?.amountLabel };
  }
  return { title: `Sent ${short(t?.to || t?.from)}`, prefix: '-', label: t?.amountLabel };
}

export default function Home({
  name,
  avatarNode,
  network,
  expanded = false,
  setExpanded,
  address,
  chain,
  txs = [],
  history,
  onSwitch,
  onOpenNetworkPicker,
  onScan,
  onSettings,
  onOpenTokens,
  onOpenSwap,
  onViewAll,
  onSend,
  onReceive,
  onOpen,
  onLock,
}) {
  const [tokens, setTokens] = useState([]);
  const [tokenBalances, setTokenBalances] = useState({});
  const [refreshingTokens, setRefreshingTokens] = useState(false);

  const balanceWei = chain?.data?.balance ?? null;
  const symbol = network?.symbol || 'ETH';
  const recentTxs = (Array.isArray(txs) ? txs : []).slice(0, 3);

  const loadTokens = useCallback(async () => {
    if (!network?.id || !address) {
      setTokens([]);
      setTokenBalances({});
      return;
    }
    setRefreshingTokens(true);
    try {
      const list = await loadCustomTokens(network.id, address);
      const safeList = Array.isArray(list) ? list : [];
      setTokens(safeList);
      if (safeList.length) {
        const bals = await fetchErc20Balances(network, safeList, address);
        setTokenBalances(bals && typeof bals === 'object' ? bals : {});
      } else {
        setTokenBalances({});
      }
    } catch {
      setTokenBalances({});
    } finally {
      setRefreshingTokens(false);
    }
  }, [network, address]);

  useEffect(() => {
    loadTokens();
  }, [loadTokens]);

  const copyAddr = async () => {
    if (!address) return;
    await Clipboard.setStringAsync(address);
  };

  const actions = [
    { key: 'send', label: 'Send', icon: ArrowUpRight, onPress: () => onSend?.() },
    { key: 'receive', label: 'Receive', icon: ArrowDownLeft, onPress: () => onReceive?.() },
    { key: 'swap', label: 'Swap', icon: ArrowLeftRight, onPress: () => onOpenSwap?.() },
    { key: 'scan', label: 'Scan QR', icon: ScanLine, onPress: () => onScan?.() },
  ];

  const visibleTokens = expanded ? tokens : tokens.slice(0, 3);

  return (
    <View style={{ gap: 14 }}>
      <View style={[s.row, { borderBottomWidth: 0, justifyContent: 'space-between', paddingVertical: 2 }]}>
        <Tap onPress={() => onSwitch?.()} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
          {avatarNode}
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text raw style={T.h2} numberOfLines={1}>
                {name || 'Account'}
              </Text>
              <ChevronDown size={16} color={C.sub} />
            </View>
            <Text style={[T.micro, { textTransform: 'none', letterSpacing: 0 }]}>Testnet</Text>
          </View>
        </Tap>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Tap
            onPress={() => onSettings?.()}
            accessibilityLabel="Settings"
            style={{
              width: 42,
              height: 42,
              borderRadius: R.tile,
              backgroundColor: C.surface,
              borderWidth: 1,
              borderColor: C.line,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <SettingsIcon size={18} color={C.text} />
          </Tap>
          <Tap
            onPress={() => onLock?.()}
            accessibilityLabel="Lock wallet"
            style={{
              width: 42,
              height: 42,
              borderRadius: R.tile,
              backgroundColor: C.surface,
              borderWidth: 1,
              borderColor: C.line,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Lock size={18} color={C.text} />
          </Tap>
        </View>
      </View>

      <Card style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Tap onPress={() => onOpenNetworkPicker?.()} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={[T.micro, { textTransform: 'none', letterSpacing: 0 }]}>
              {`${symbol} · ${network?.name || 'Network'}`}
            </Text>
            <ChevronDown size={14} color={C.sub} />
          </Tap>

          <Tap
            onPress={() => {
              chain?.refresh?.();
              loadTokens();
            }}
            accessibilityLabel="Refresh balance"
            style={{
              width: 38,
              height: 38,
              borderRadius: R.tile,
              backgroundColor: C.soft,
              borderWidth: 1,
              borderColor: C.line,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <RefreshCw size={16} color={C.text} />
          </Tap>
        </View>

        <View style={{ gap: 4 }}>
          <Text style={T.hero} numberOfLines={1} adjustsFontSizeToFit>
            {`${fmtBalance(balanceWei, 18, 4)} ${symbol}`}
          </Text>
          <Tap onPress={copyAddr} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}>
            <Text style={[T.data, { color: C.sub }]}>{short(address)}</Text>
            <Copy size={14} color={C.sub} />
          </Tap>
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          {actions.map(act => {
            const Icon = act.icon;
            return (
              <Tap
                key={act.key}
                onPress={act.onPress}
                style={{
                  flex: 1,
                  minHeight: 64,
                  borderRadius: R.tile,
                  backgroundColor: C.soft,
                  borderWidth: 1,
                  borderColor: C.line,
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  paddingHorizontal: 4,
                }}
              >
                <Icon size={18} color={C.text} />
                <Text style={[T.micro, { textTransform: 'none', letterSpacing: 0, color: C.text }]} numberOfLines={1}>
                  {act.label}
                </Text>
              </Tap>
            );
          })}
        </View>
      </Card>

      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={T.h2}>{`Tokens ${tokens.length}`}</Text>
          <Tap
            onPress={() => onOpenTokens?.()}
            hitSlop={8}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 3,
              minHeight: 36,
              paddingHorizontal: 6,
            }}
          >
            <Text style={[T.body, { fontSize: 14, lineHeight: 18, color: C.sub }]}>Manage</Text>
            <ChevronRight size={16} color={C.sub} />
          </Tap>
        </View>

        <Card style={{ paddingVertical: 2 }}>
          {visibleTokens.length === 0 ? (
            <Tap onPress={() => onOpenTokens?.()} style={{ paddingVertical: 14, alignItems: 'center', gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Coins size={15} color={C.accent} />
                <Text style={T.btn}>Import ERC-20 tokens</Text>
              </View>
              <Text style={[T.micro, { textTransform: 'none', letterSpacing: 0 }]}>
                Imported tokens on this network appear here.
              </Text>
            </Tap>
          ) : (
            visibleTokens.map((t, idx) => {
              const key = String(t.address || '').toLowerCase();
              const bal = tokenBalances[key] ?? t.balance;
              return (
                <Tap
                  key={key || idx}
                  onPress={() => onOpenTokens?.()}
                  style={[
                    s.row,
                    {
                      justifyContent: 'space-between',
                      borderBottomWidth: idx === visibleTokens.length - 1 && tokens.length <= 3 ? 0 : 1,
                    },
                  ]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={T.btn}>{t.symbol}</Text>
                    <Text style={[T.micro, { textTransform: 'none', letterSpacing: 0 }]}>
                      {`${t.name || 'ERC-20'} · ${short(t.address)}`}
                    </Text>
                  </View>
                  <Text style={T.data}>
                    {refreshingTokens && bal == null ? '...' : `${fmtTokenUnits(bal, t.decimals)} ${t.symbol}`}
                  </Text>
                </Tap>
              );
            })
          )}
          {tokens.length > 3 && typeof setExpanded === 'function' && (
            <Tap onPress={() => setExpanded(v => !v)} style={{ paddingVertical: 10, alignItems: 'center' }}>
              <Text style={[T.micro, { textTransform: 'none', letterSpacing: 0, color: C.accent }]}>
                {expanded ? 'Show less' : 'Show more'}
              </Text>
            </Tap>
          )}
        </Card>
      </View>

      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={T.h2}>History</Text>
          <Tap
            onPress={() => onViewAll?.()}
            hitSlop={8}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 3,
              minHeight: 36,
              paddingHorizontal: 6,
            }}
          >
            <Text style={[T.body, { fontSize: 14, lineHeight: 18, color: C.sub }]}>View all</Text>
            <ChevronRight size={16} color={C.sub} />
          </Tap>
        </View>

        <Card style={{ paddingVertical: 2 }}>
          {recentTxs.length === 0 ? (
            <Text style={[T.body, { paddingVertical: 14, textAlign: 'center' }]}>
              {history?.loading ? 'Loading...' : 'No recent transactions.'}
            </Text>
          ) : (
            recentTxs.map((t, idx) => {
              const info = describeHistoryTx(t, network, address);
              const val = toBigIntOrZero(t?.value);
              const amountText = formatLabeledAmount(info.label, val, info.prefix, symbol);
              return (
                <Tap
                  key={t.hash || idx}
                  onPress={() => onOpen?.(t.hash)}
                  style={[
                    s.row,
                    {
                      justifyContent: 'space-between',
                      borderBottomWidth: idx === recentTxs.length - 1 ? 0 : 1,
                    },
                  ]}
                >
                  <View style={{ gap: 2 }}>
                    <Text style={T.btn}>{info.title}</Text>
                    <Status value={t.status} />
                  </View>
                  <Text style={T.data}>{amountText}</Text>
                </Tap>
              );
            })
          )}
        </Card>
      </View>
    </View>
  );
}