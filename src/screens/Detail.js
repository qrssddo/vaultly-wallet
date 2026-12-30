import React, { useMemo, useState } from 'react';
import { Linking, Modal, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { ArrowUpRight, Check, Copy, RefreshCw, X } from 'lucide-react-native';
import { C, R, T } from '../theme';
import { Button, IconButton, Mesh, Tap, Text, s } from '../ui';
import { short } from '../tx/format';

function resolveExplorerMeta(tx, network) {
  const chainId = Number(tx?.chainId ?? network?.chainId ?? network?.id);
  const configuredBase =
    network?.blockExplorers?.default?.url ||
    network?.explorerUrl ||
    network?.explorer ||
    '';

  if (configuredBase) {
    const clean = String(configuredBase).replace(/\/+$/, '');
    const label =
      network?.blockExplorers?.default?.name ||
      (chainId === 11155111 ? 'Etherscan' : chainId === 84532 ? 'Basescan' : 'Explorer');
    return { baseUrl: clean, label };
  }

  if (chainId === 11155111) {
    return { baseUrl: 'https://sepolia.etherscan.io', label: 'Etherscan' };
  }
  if (chainId === 84532) {
    return { baseUrl: 'https://sepolia.basescan.org', label: 'Basescan' };
  }
  return { baseUrl: '', label: 'Explorer' };
}

function formatDateLabel(tx) {
  const raw =
    tx?.timestamp ??
    tx?.date ??
    tx?.createdAt ??
    tx?.time ??
    tx?.blockTime ??
    tx?.minedAt;

  if (raw == null || raw === '') return '—';

  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return '—';
    return raw.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }

  const num = typeof raw === 'number' ? raw : Number(raw);
  const d =
    Number.isFinite(num) && String(raw).trim() !== ''
      ? new Date(num < 1e12 ? num * 1000 : num)
      : new Date(String(raw));

  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatAmount2(value, symbol = '', decimals = 18) {
  if (value === undefined || value === null || value === '') {
    return symbol ? `0 ${symbol}` : '0';
  }
  let num = Number(value);
  if (typeof value === 'bigint' || (typeof value === 'string' && /^-?\d+$/.test(value.trim()))) {
    const raw = typeof value === 'bigint' ? value : BigInt(value.trim());
    const sign = raw < 0n ? '-' : '';
    const abs = raw < 0n ? -raw : raw;
    const base = 10n ** BigInt(decimals);
    const whole = abs / base;
    const frac = (abs % base).toString().padStart(decimals, '0').slice(0, 6);
    num = Number(`${sign}${whole}.${frac}`);
  }
  if (!Number.isFinite(num)) {
    return symbol ? `${value} ${symbol}` : String(value);
  }
  const rounded = Math.abs(num) === 0 ? 0 : Number(num.toFixed(2));
  const formatted = rounded.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return symbol ? `${formatted} ${symbol}` : formatted;
}

function DetailRow({ label, value, copyValue, valueColor }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!copyValue) return;
    await Clipboard.setStringAsync(String(copyValue));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const valueText = (
    <Text
      style={[
        T.data,
        { opacity: 1 },
        valueColor ? { color: valueColor } : null,
      ]}
      numberOfLines={1}
    >
      {value}
    </Text>
  );

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 15,
        borderBottomWidth: 1,
        borderColor: C.line,
        gap: 12,
      }}
    >
      <Text style={[T.body, { color: C.sub }]}>{label}</Text>
      {copyValue ? (
        <Tap
          onPress={handleCopy}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '68%' }}
        >
          {valueText}
          {copied ? <Check size={15} color={C.ok} /> : <Copy size={15} color={C.sub} />}
        </Tap>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', maxWidth: '68%' }}>
          {valueText}
        </View>
      )}
    </View>
  );
}

export default function Detail({
  visible = true,
  tx,
  network,
  symbol = 'ETH',
  onRefresh,
  onClose,
}) {
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);

  const explorer = useMemo(() => resolveExplorerMeta(tx, network), [tx, network]);
  const txUrl = tx?.hash && explorer.baseUrl ? `${explorer.baseUrl}/tx/${tx.hash}` : '';

  const statusRaw = String(tx?.status || 'pending').toLowerCase();
  const isSuccess = statusRaw === 'success' || statusRaw === 'confirmed' || statusRaw === 'succeeded';
  const isFailed = statusRaw === 'failed' || statusRaw === 'reverted';
  const statusLabel = isSuccess ? 'Succeeded' : isFailed ? 'Failed' : 'Pending';
  const statusColor = isSuccess ? C.ok : isFailed ? C.fail : C.warn;

  const amountLabel = useMemo(() => {
    const sym = tx?.symbol || network?.symbol || symbol || 'ETH';
    if (tx?.amountLabel) return tx.amountLabel;
    if (tx?.amountInLabel) return tx.amountInLabel;
    return formatAmount2(tx?.value, sym, 18);
  }, [tx, network, symbol]);

  const isContractInteraction = Boolean(tx?.data && tx.data !== '0x');

  const handleClose = () => {
    setRefreshing(false);
    onClose?.();
  };

  const handleRefresh = async () => {
    if (!onRefresh || refreshing) return;
    setRefreshing(true);
    try {
      await onRefresh(tx);
    } finally {
      setRefreshing(false);
    }
  };

  const handleOpenExplorer = async () => {
    if (!txUrl) return;
    try {
      await Linking.openURL(txUrl);
    } catch {}
  };

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={handleClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: C.bg,
          paddingTop: Math.max(insets.top, 12) + 8,
          paddingBottom: Math.max(insets.bottom, 16) + 8,
          paddingHorizontal: 20,
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <View pointerEvents="none" style={{ position: 'absolute', inset: 0 }}>
          <Mesh />
        </View>

        <View
          style={[
            s.row,
            {
              borderBottomWidth: 0,
              justifyContent: 'space-between',
              paddingVertical: 0,
              zIndex: 10,
            },
          ]}
        >
          <Text style={T.h2}>{tx?.type === 'swap' ? 'Swap' : 'Sent'}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {onRefresh && (
              <IconButton icon={RefreshCw} label="Refresh" onPress={handleRefresh} disabled={refreshing} />
            )}
            <IconButton icon={X} label="Close" onPress={handleClose} />
          </View>
        </View>

        <ScrollView contentContainerStyle={{ gap: 18, paddingBottom: 12 }} showsVerticalScrollIndicator={false}>
          <View style={{ alignItems: 'center', gap: 8, paddingTop: 10 }}>
            <View
              style={{
                width: 56,
                height: 56,
                borderRadius: 28,
                backgroundColor: C.soft,
                borderWidth: 1,
                borderColor: C.line,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ArrowUpRight size={22} color={C.text} />
            </View>
            <Text style={[T.hero, { fontSize: 34, lineHeight: 40 }]}>{amountLabel}</Text>
            {isContractInteraction && (
              <Text style={[T.micro, { color: C.sub }]}>CONTRACT INTERACTION (0 NATIVE SENT)</Text>
            )}
          </View>

          <View
            style={{
              backgroundColor: C.card,
              borderRadius: R.card,
              borderWidth: 1,
              borderColor: C.line,
              paddingHorizontal: 16,
            }}
          >
            <DetailRow label="Date" value={formatDateLabel(tx)} />
            <DetailRow label="Status" value={statusLabel} valueColor={statusColor} />
            <DetailRow label="To" value={tx?.to ? short(tx.to) : '—'} copyValue={tx?.to || ''} />
            {tx?.from && <DetailRow label="From" value={short(tx.from)} copyValue={tx.from} />}
            {tx?.nonce !== undefined && tx?.nonce !== null && (
              <DetailRow label="Nonce" value={String(tx.nonce)} />
            )}
            <DetailRow label="Network" value={network?.name || 'Sepolia'} />
            {tx?.hash && <DetailRow label="Tx Hash" value={short(tx.hash)} copyValue={tx.hash} />}
          </View>
        </ScrollView>

        <Button
          accent
          title={`View on ${explorer.label}`}
          onPress={handleOpenExplorer}
          disabled={!txUrl}
        />
      </View>
    </Modal>
  );
}