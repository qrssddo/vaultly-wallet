import React, { useMemo, useState } from 'react';
import { View, ScrollView } from 'react-native';
import {
  ArrowLeft,
  Search,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  RefreshCw,
} from 'lucide-react-native';
import { C, T, R } from '../theme';
import { Card, Text, TextInput, IconButton, Tap, Status, s } from '../ui';
import { fmtBalance, formatDecimals, short } from '../tx/format';
import { getChainSwapConfig } from '../tx/swap';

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

function normalizeAmountText(raw, fallbackSymbol = 'ETH') {
  if (raw == null || raw === '') return `0 ${fallbackSymbol}`;
  const str = String(raw).trim();
  const match = str.match(/^([+-]?)\s*([0-9]+(?:[.,][0-9]+)?)(?:\s+(.*))?$/);
  if (!match) return str;
  const num = formatDecimals(match[2], 4, { keepTrailingZeros: false });
  const sign = num === '0' ? '' : (match[1] || '');
  const sym = (match[3] || fallbackSymbol).trim();
  return `${sign}${num} ${sym}`;
}

function getDateGroupKey(tx) {
  const raw = tx?.time ?? tx?.createdAt;
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return 'Recent';
  const ms = num < 1e12 ? num * 1000 : num;
  try {
    return new Date(ms).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return 'Recent';
  }
}

function safeSwapConfig(chainId) {
  try {
    return getChainSwapConfig(chainId) || {};
  } catch {
    return {};
  }
}

function classifyTx(tx, network, address) {
  const chainId = Number(network?.chainId ?? network?.id);
  const cfg = safeSwapConfig(chainId);
  const symbol = network?.symbol || 'ETH';
  const toLow = String(tx?.to || '').toLowerCase();
  const fromLow = String(tx?.from || '').toLowerCase();
  const addrLow = String(address || '').toLowerCase();
  const val = toBigIntOrZero(tx?.value);

  const isWeth = Boolean(cfg.weth && toLow === String(cfg.weth).toLowerCase());
  const isRouter = Boolean(cfg.router && toLow === String(cfg.router).toLowerCase());

  if (tx?.mode === 'wrap' || (isWeth && val > 0n && tx?.type !== 'send')) {
    return {
      kind: 'swap',
      title: 'Wrapped',
      subtitle: 'ETH → WETH',
      primaryAmount: `-${fmtBalance(val, 18, 4)} ${symbol}`,
      primaryColor: C.text,
      secondaryAmount: `+${fmtBalance(val, 18, 4)} WETH`,
      secondaryColor: C.ok,
      icon: 'swap',
    };
  }

  if (tx?.mode === 'unwrap') {
    return {
      kind: 'swap',
      title: 'Unwrapped',
      subtitle: 'WETH → ETH',
      primaryAmount: normalizeAmountText(tx?.amountOutLabel || `+${fmtBalance(val, 18, 4)} ${symbol}`, symbol),
      primaryColor: C.ok,
      secondaryAmount: tx?.amountInLabel ? normalizeAmountText(tx.amountInLabel, 'WETH') : 'WETH Contract',
      secondaryColor: C.sub,
      icon: 'swap',
    };
  }

  if (tx?.type === 'swap' || tx?.mode === 'router' || isRouter) {
    const pair = tx?.fromSymbol && tx?.toSymbol ? `${tx.fromSymbol} → ${tx.toSymbol}` : 'Router Swap';
    return {
      kind: 'swap',
      title: 'Swapped',
      subtitle: pair,
      primaryAmount: tx?.receivedLabel ? normalizeAmountText(tx.receivedLabel, symbol) : 'Swap Tx',
      primaryColor: C.ok,
      secondaryAmount: tx?.paidLabel
        ? normalizeAmountText(tx.paidLabel, symbol)
        : val > 0n
          ? `-${fmtBalance(val, 18, 4)} ${symbol}`
          : `0 ${symbol}`,
      secondaryColor: C.sub,
      icon: 'swap',
    };
  }

  const isIncoming =
    tx?.direction === 'in' || (addrLow && toLow === addrLow && fromLow && fromLow !== addrLow);

  if (isIncoming) {
    return {
      kind: 'received',
      title: 'Received',
      subtitle: `From ${short(tx?.from || tx?.to)}`,
      primaryAmount: `+${fmtBalance(val, 18, 4)} ${symbol}`,
      primaryColor: C.ok,
      secondaryAmount: '',
      secondaryColor: C.sub,
      icon: 'in',
    };
  }

  return {
    kind: 'sent',
    title: 'Sent',
    subtitle: `To ${short(tx?.to || tx?.from)}`,
    primaryAmount: `-${fmtBalance(val, 18, 4)} ${symbol}`,
    primaryColor: C.text,
    secondaryAmount: '',
    secondaryColor: C.sub,
    icon: 'out',
  };
}

export default function History({
  txs = [],
  network,
  address,
  loading = false,
  onRefresh,
  onOpen,
  onBack,
}) {
  const [query, setQuery] = useState('');

  const safeTxs = Array.isArray(txs) ? txs : [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return safeTxs.filter(tx => {
      const meta = classifyTx(tx, network, address);
      if (!q) return true;
      return (
        String(tx?.hash || '').toLowerCase().includes(q) ||
        String(tx?.to || '').toLowerCase().includes(q) ||
        String(tx?.from || '').toLowerCase().includes(q) ||
        meta.title.toLowerCase().includes(q) ||
        meta.subtitle.toLowerCase().includes(q)
      );
    });
  }, [safeTxs, query, network, address]);

  const grouped = useMemo(() => {
    const map = new Map();
    for (const tx of filtered) {
      const key = getDateGroupKey(tx);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(tx);
    }
    return Array.from(map.entries());
  }, [filtered]);

  return (
    <View style={{ flex: 1, gap: 12 }}>
      <View style={[s.row, { flexShrink: 0, borderBottomWidth: 0, justifyContent: 'space-between', paddingVertical: 2 }]}>
        <IconButton icon={ArrowLeft} label="Back" onPress={onBack} />
        <Text style={T.h2}>Recent Activity</Text>
        <IconButton icon={RefreshCw} label="Refresh" onPress={onRefresh} />
      </View>

      <View
        style={{
          flexShrink: 0,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          borderWidth: 1,
          borderColor: C.line,
          borderRadius: R.tile,
          backgroundColor: C.card,
          paddingHorizontal: 12,
          minHeight: 46,
        }}
      >
        <Search size={16} color={C.sub} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search hash, address, or action"
          placeholderTextColor={C.sub}
          autoCapitalize="none"
          style={[T.body, { flex: 1 }]}
        />
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ gap: 16, paddingBottom: 28 }}
        showsVerticalScrollIndicator={false}
      >
        {grouped.length === 0 ? (
          <Card>
            <Text style={[T.body, { textAlign: 'center', paddingVertical: 14 }]}>
              {loading
                ? 'Loading transactions...'
                : safeTxs.length === 0
                  ? 'No recent transactions.'
                  : 'No matching transactions.'}
            </Text>
          </Card>
        ) : (
          grouped.map(([dateLabel, items]) => (
            <View key={dateLabel} style={{ gap: 8 }}>
              <Text style={[T.micro, { color: C.sub, letterSpacing: 0.4 }]}>{dateLabel}</Text>

              <View style={{ gap: 8 }}>
                {items.map((tx, idx) => {
                  const meta = classifyTx(tx, network, address);
                  const Icon =
                    meta.icon === 'swap'
                      ? ArrowLeftRight
                      : meta.icon === 'in'
                        ? ArrowDownLeft
                        : ArrowUpRight;

                  return (
                    <Tap
                      key={tx?.hash || `${dateLabel}-${idx}`}
                      onPress={() => onOpen?.(tx?.hash)}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        backgroundColor: C.card,
                        borderWidth: 1,
                        borderColor: C.line,
                        borderRadius: R.card,
                        paddingHorizontal: 14,
                        paddingVertical: 12,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
                        <View
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: 20,
                            backgroundColor: C.soft,
                            borderWidth: 1,
                            borderColor: C.line,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Icon size={18} color={meta.icon === 'in' ? C.ok : C.text} />
                        </View>

                        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Text style={T.btn} numberOfLines={1}>
                              {meta.title}
                            </Text>
                            <Status value={tx?.status} />
                          </View>
                          <Text style={[T.micro, { color: C.sub }]} numberOfLines={1}>
                            {meta.subtitle}
                          </Text>
                        </View>
                      </View>

                      <View style={{ alignItems: 'flex-end', gap: 2 }}>
                        <Text style={[T.data, { color: meta.primaryColor }]} numberOfLines={1}>
                          {meta.primaryAmount}
                        </Text>
                        {!!meta.secondaryAmount && (
                          <Text style={[T.micro, { color: meta.secondaryColor }]} numberOfLines={1}>
                            {meta.secondaryAmount}
                          </Text>
                        )}
                      </View>
                    </Tap>
                  );
                })}
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}