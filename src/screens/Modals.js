import React, { useState, useEffect, useRef, useMemo } from 'react';
import { View, Modal, ScrollView, KeyboardAvoidingView, ActivityIndicator, Animated, PanResponder } from 'react-native';
import { Text, TextInput } from '../ui';
import { SlideUp } from '../motion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X, Delete, ChevronRight, ChevronDown, ScanLine, ArrowLeft, Clock, Search } from 'lucide-react-native';
import * as Clipboard from 'expo-clipboard';
import { encodeFunctionData, getAddress, isAddress, parseAbi, parseUnits } from 'viem';
import { C, T, R } from '../theme';
import { Button, Card, Row, Tap, Mesh, IconButton } from '../ui';
import { fmtSend, formatDecimals, fromUnits, short } from '../tx/format';
import { parseTarget } from '../tx/validate';
import { createRpc } from '../rpc/client';
import { loadCustomTokens, fetchErc20Balances } from '../rpc/erc20';
import Scanner from './Scanner';
import { prepareSend, confirmSend } from '../tx/send';
import * as CryptoMod from '../crypto';

const ERC20_TRANSFER_ABI = parseAbi([
  'function transfer(address to, uint256 amount) returns (bool)',
]);

const FEE_TIERS = [
  { key: 'slow', label: 'Slow', mult: 1.0 },
  { key: 'standard', label: 'Standard', mult: 1.25 },
  { key: 'fast', label: 'Fast', mult: 1.5 },
];

function SlideToApprove({ label = 'Slide to approve', disabled = false, onApprove }) {
  const [trackWidth, setTrackWidth] = useState(0);
  const height = 64;
  const knobSize = height;
  const maxTravel = Math.max(0, trackWidth - knobSize);
  const translateX = useRef(new Animated.Value(0)).current;
  const triggered = useRef(false);
  const maxTravelRef = useRef(maxTravel);
  const onApproveRef = useRef(onApprove);
  const disabledRef = useRef(disabled);

  maxTravelRef.current = maxTravel;
  onApproveRef.current = onApprove;
  disabledRef.current = disabled;

  useEffect(() => {
    if (disabled) {
      triggered.current = false;
      translateX.setValue(0);
    }
  }, [disabled, translateX]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !disabledRef.current,
      onMoveShouldSetPanResponder: (_, g) => !disabledRef.current && Math.abs(g.dx) > 4,
      onPanResponderMove: (_, g) => {
        if (disabledRef.current || triggered.current) return;
        const next = Math.max(0, Math.min(maxTravelRef.current, g.dx));
        translateX.setValue(next);
      },
      onPanResponderRelease: (_, g) => {
        if (disabledRef.current || triggered.current) return;
        const limit = maxTravelRef.current;
        if (limit > 0 && g.dx >= limit * 0.72) {
          triggered.current = true;
          Animated.timing(translateX, {
            toValue: limit,
            duration: 140,
            useNativeDriver: true,
          }).start(async () => {
            try {
              if (typeof onApproveRef.current === 'function') {
                await onApproveRef.current();
              }
            } finally {
              triggered.current = false;
              translateX.setValue(0);
            }
          });
        } else {
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
            stiffness: 180,
            damping: 22,
          }).start();
        }
      },
    })
  ).current;

  const fillOpacity = trackWidth > 0
    ? translateX.interpolate({
        inputRange: [0, Math.max(1, maxTravel * 0.12)],
        outputRange: [0, 1],
        extrapolate: 'clamp',
      })
    : 0;

  const labelOpacity = trackWidth > 0
    ? translateX.interpolate({
        inputRange: [0, Math.max(1, maxTravel * 0.5)],
        outputRange: [1, 0],
        extrapolate: 'clamp',
      })
    : 1;

  return (
    <View
      onLayout={e => setTrackWidth(e.nativeEvent.layout.width)}
      style={{
        height,
        borderRadius: height / 2,
        backgroundColor: C.surface,
        borderWidth: 1,
        borderColor: C.line,
        justifyContent: 'center',
        overflow: 'hidden',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          right: 0,
          borderRadius: height / 2,
          backgroundColor: C.accent,
          opacity: fillOpacity,
          transform: [
            {
              translateX: translateX.interpolate({
                inputRange: [0, Math.max(1, maxTravel)],
                outputRange: [-Math.max(1, maxTravel), 0],
                extrapolate: 'clamp',
              }),
            },
          ],
        }}
      />
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: knobSize + 16,
          right: 22,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: labelOpacity,
        }}
      >
        <Text numberOfLines={1} style={[T.btn, { color: C.sub, textAlign: 'center' }]}>
          {label}
        </Text>
      </Animated.View>
      <Animated.View
        {...panResponder.panHandlers}
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: knobSize,
          height: knobSize,
          borderRadius: knobSize / 2,
          backgroundColor: C.accent,
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ translateX }],
        }}
      >
        <ChevronRight size={22} color={C.bg} />
      </Animated.View>
    </View>
  );
}

export function Sheet({ title, busy, locked = false, scrollable = true, onClose, onBack, rightAction, children }) {
  const i = useSafeAreaInsets();
  if (locked) return null;
  const body = (
    <View style={{ flex: 1, padding: 18, paddingTop: i.top + 10, paddingBottom: i.bottom + 16, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {onBack
          ? <IconButton icon={ArrowLeft} label="Back" disabled={busy} onPress={() => onBack?.()} />
          : <IconButton icon={X} label="Close" disabled={busy} onPress={() => onClose?.()} />}
        <Text style={[T.h2, { flex: 1, textAlign: 'center' }]} numberOfLines={1}>{title}</Text>
        {rightAction || <View style={{ width: 40 }} />}
      </View>
      {children}
    </View>
  );
  return (
    <Modal visible animationType="none" statusBarTranslucent onRequestClose={() => { if (!busy) onClose?.(); }}>
      <Mesh />
      <SlideUp style={{ flex: 1 }}>
        <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={i.top} style={{ flex: 1 }}>
          {scrollable ? (
            <ScrollView
              scrollEnabled={!busy}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ flexGrow: 1 }}
            >
              {body}
            </ScrollView>
          ) : body}
        </KeyboardAvoidingView>
      </SlideUp>
    </Modal>
  );
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'];
const PERCENTS = [25, 50, 75, 100];

const press = (value, key) => {
  const current = String(value ?? '');
  if (key === 'del') return current.slice(0, -1);
  if (key === '.') {
    if (current.includes('.')) return current;
    if (!current || current === '0') return '0.';
    return current + '.';
  }
  const dotIdx = current.indexOf('.');
  if (dotIdx !== -1 && current.length - dotIdx - 1 >= 18) return current;
  if (current.length >= 30) return current;
  if (current === '0') return key;
  return current + key;
};

const initials = label => (label || '??').trim().split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase() || '').join('');

function formatUsedAgo(time) {
  const ts = Number(time || 0);
  if (!ts) return 'Recently used';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Used just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `Used ${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Used ${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `Used ${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `Used ${months}mo ago`;
  const years = Math.floor(days / 365);
  return `Used ${Math.max(1, years)}y ago`;
}

function formatAmountDisplay(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '0';
  const [intPart, fracPart] = s.split('.');
  const baseInt = intPart || '0';
  if (fracPart === undefined) return baseInt;
  return `${baseInt}.${fracPart.slice(0, 6)}`;
}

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
    return formatDecimals(`${whole.toString()}.${frac}`, 6);
  } catch {
    return '0';
  }
}

function toWeiBigInt(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'bigint') return raw >= 0n ? raw : 0n;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) return BigInt(Math.floor(raw));
  if (typeof raw === 'string') {
    const s = raw.trim();
    if (!s) return null;
    if (/^0x[0-9a-f]+$/i.test(s)) return BigInt(s);
    if (/^\d+n?$/.test(s)) return BigInt(s.replace(/n$/, ''));
    const [intPart = '0', fracPart = ''] = s.split('.');
    const padded = (fracPart + '0'.repeat(18)).slice(0, 18);
    return BigInt(intPart || '0') * (10n ** 18n) + BigInt(padded);
  }
  return null;
}

function scaleFee(value, mult) {
  const base = BigInt(value || 0n);
  const factor = BigInt(Math.round(Number(mult || 1) * 100));
  return (base * factor) / 100n;
}

async function fetchRpcBalanceWei(network, address) {
  const rpcUrl = network?.rpc || network?.rpcUrl || network?.url;
  if (!rpcUrl || !address) return null;
  const res = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'eth_getBalance',
      params: [address, 'latest'],
    }),
  });
  const json = await res.json();
  if (typeof json?.result === 'string' && /^0x[0-9a-f]+$/i.test(json.result)) {
    return BigInt(json.result);
  }
  return null;
}

export function SendModal({
  network,
  address,
  balance,
  balanceWei,
  rpcError,
  contacts = [],
  recentRecipients = [],
  startScanning,
  locked = false,
  onClose,
  onSent,
}) {
  const nativeSymbol = network?.symbol || 'ETH';
  const networkName = network?.name || 'Network';
  const networkId = network?.chainId ?? network?.id;

  const [step, setStep] = useState(startScanning ? 'recipient' : 'token');
  const [searchToken, setSearchToken] = useState('');
  const [customTokens, setCustomTokens] = useState([]);
  const [tokenBalances, setTokenBalances] = useState({});
  const [selectedAsset, setSelectedAsset] = useState(() => ({
    kind: 'native',
    symbol: nativeSymbol,
    name: networkName,
    decimals: 18,
  }));

  const [to, setTo] = useState('');
  const [recipientLabel, setRecipientLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [feeTier, setFeeTier] = useState('standard');
  const [showTechDetails, setShowTechDetails] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [scanning, setScanning] = useState(!!startScanning);
  const [liveBalanceWei, setLiveBalanceWei] = useState(() => toWeiBigInt(balanceWei ?? balance));

  useEffect(() => {
    setSelectedAsset(prev =>
      prev?.kind === 'native'
        ? { kind: 'native', symbol: nativeSymbol, name: networkName, decimals: 18 }
        : prev
    );
  }, [nativeSymbol, networkName]);

  useEffect(() => {
    if (!network?.id || !address) return;
    let cancelled = false;
    loadCustomTokens(network.id, address)
      .then(async list => {
        if (cancelled) return;
        setCustomTokens(list || []);
        if (list?.length) {
          const bals = await fetchErc20Balances(network, list, address).catch(() => ({}));
          if (!cancelled) setTokenBalances(bals || {});
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [network, address]);

  useEffect(() => {
    const propWei = toWeiBigInt(balanceWei ?? balance);
    if (propWei !== null) {
      setLiveBalanceWei(propWei);
      return;
    }
    let cancelled = false;
    fetchRpcBalanceWei(network, address)
      .then(wei => {
        if (!cancelled && wei !== null) setLiveBalanceWei(wei);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [balance, balanceWei, network, address]);

  useEffect(() => {
    if (locked) {
      setBusy(false);
      setScanning(false);
    }
  }, [locked]);

  const tokenOptions = useMemo(() => {
    const nativeItem = {
      kind: 'native',
      key: 'native',
      symbol: nativeSymbol,
      name: networkName,
      decimals: 18,
      balanceLabel: `${fmtSend(fromUnits(liveBalanceWei ?? 0n))} ${nativeSymbol}`,
    };
    const ercItems = (customTokens || []).map(t => {
      const k = String(t.address || '').toLowerCase();
      const raw = tokenBalances[k] ?? t.balance;
      return {
        kind: 'erc20',
        key: k,
        address: t.address,
        symbol: t.symbol,
        name: t.name || 'ERC-20',
        decimals: Number(t.decimals || 18),
        balanceLabel: `${fmtTokenUnits(raw, t.decimals)} ${t.symbol}`,
      };
    });
    const q = searchToken.trim().toLowerCase();
    const all = [nativeItem, ...ercItems];
    if (!q) return all;
    return all.filter(
      item =>
        String(item.symbol || '').toLowerCase().includes(q) ||
        String(item.name || '').toLowerCase().includes(q) ||
        (item.address && String(item.address).toLowerCase().includes(q))
    );
  }, [nativeSymbol, networkName, customTokens, tokenBalances, liveBalanceWei, searchToken]);

  const scanned = data => {
  const raw = String(data ?? '').trim();
  setError('');
  try {
    const parsed = parseTarget(raw, networkId);
    setScanning(false);
    setTo(parsed);
    setRecipientLabel('');
    setStep('amount');
  } catch (e) {
    setScanning(false);
    setTo('');
    setError(e?.message || 'Invalid QR target.');
  }
};

  const handlePaste = async () => {
    setError('');
    try {
      const text = (await Clipboard.getStringAsync())?.trim() || '';
      if (!text) return setError('Clipboard is empty.');
      const parsed = parseTarget(text, networkId);
      setTo(parsed);
      setRecipientLabel('');
      setStep('amount');
    } catch (e) {
      setError(e?.message || 'Invalid address in clipboard.');
    }
  };

  const handleCopyAddress = async (key, addr) => {
    if (!addr) return;
    await Clipboard.setStringAsync(String(addr));
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey(prev => (prev === key ? '' : prev));
    }, 1400);
  };

  const selectRecipient = (addr, label = '') => {
    setError('');
    setTo(addr);
    setRecipientLabel(label);
    setStep('amount');
  };

  const continueFromRecipient = () => {
    setError('');
    try {
      const parsed = parseTarget(to.trim(), networkId);
      setTo(parsed);
      setStep('amount');
    } catch (e) {
      setError(e?.message || 'Invalid recipient.');
    }
  };

  const applyPercent = async pct => {
    setError('');
    if (selectedAsset?.kind === 'erc20') {
      const key = String(selectedAsset.address || '').toLowerCase();
      const raw = tokenBalances[key];
      if (raw == null) return setError('Token balance is not available.');
      const dec = Number(selectedAsset.decimals || 18);
      const rawBig = toWeiBigInt(raw);
      if (rawBig === null) return setError('Token balance is not available.');
      const scaled = (rawBig * BigInt(pct)) / 100n;
      setAmount(fmtTokenUnits(scaled, dec));
      return;
    }
    let wei = toWeiBigInt(balanceWei ?? balance) ?? liveBalanceWei;
    if (wei === null) {
      try {
        wei = await fetchRpcBalanceWei(network, address);
        if (wei !== null) setLiveBalanceWei(wei);
      } catch {}
    }
    if (wei === null) {
      setError('Balance is not available for percentage calculation.');
      return;
    }
    const scaled = (wei * BigInt(pct)) / 100n;
    setAmount(fmtSend(fromUnits(scaled)));
    if (pct === 100 && wei > 0n) {
      setError(`100% selected. Sending may fail because a ${nativeSymbol} reserve is needed to cover the network fee.`);
    }
  };

  const run = async fn => {
    setBusy(true);
    setError('');
    try {
      if (typeof fn === 'function') await fn();
    } catch (e) {
      setError(e?.message || 'Action failed.');
    }
    setBusy(false);
  };

  const review = () => run(async () => {
    const cleanAmount = amount.replace(/\.$/, '');
    const numericAmount = Number(cleanAmount);
    if (!cleanAmount || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      throw new Error('Enter an amount greater than 0.');
    }

    if (selectedAsset?.kind === 'erc20') {
      if (!isAddress(to)) throw new Error('Enter a valid recipient address.');
      const amtWei = parseUnits(cleanAmount, Number(selectedAsset.decimals || 18));
      if (amtWei <= 0n) throw new Error('Enter an amount greater than 0.');
      const rpc = createRpc(network);
      const [nonce, fees, nativeBal] = await Promise.all([
        rpc.use(c => c.getTransactionCount({ address, blockTag: 'pending' })),
        rpc.use(c => c.estimateFeesPerGas()).catch(() => ({})),
        rpc.use(c => c.getBalance({ address })).catch(() => liveBalanceWei ?? 0n),
      ]);
      const chainId = Number(network?.chainId ?? networkId);
      const gas = 120000n;
      const maxFeePerGas = fees?.maxFeePerGas ?? 2_000_000_000n;
      const maxPriorityFeePerGas = fees?.maxPriorityFeePerGas ?? 1_000_000_000n;
      const data = encodeFunctionData({
        abi: ERC20_TRANSFER_ABI,
        functionName: 'transfer',
        args: [getAddress(to), amtWei],
      });
      setPreview({
        kind: 'erc20',
        from: address,
        to: getAddress(selectedAsset.address),
        recipient: getAddress(to),
        symbol: selectedAsset.symbol,
        amountLabel: formatDecimals(cleanAmount, 6),
        balance: nativeBal,
        value: 0n,
        data,
        gas,
        nonce,
        chainId,
        fee: gas * maxFeePerGas,
        maxFeePerGas,
        maxPriorityFeePerGas,
      });
      setShowTechDetails(false);
      setStep('review');
      return;
    }

    const result = await prepareSend(network, { from: address, to, amount: cleanAmount });
    if (result?.error) throw new Error(result.error);
    setPreview({ ...result, kind: 'native', symbol: nativeSymbol, amountLabel: formatDecimals(cleanAmount, 6) });
    setShowTechDetails(false);
    setStep('review');
  });

  const activeTier = FEE_TIERS.find(t => t.key === feeTier) || FEE_TIERS[1];
  const adjustedPreview = useMemo(() => {
    if (!preview) return null;
    if (preview.kind === 'erc20') {
      const maxFeePerGas = scaleFee(preview.maxFeePerGas || 2_000_000_000n, activeTier.mult);
      const maxPriorityFeePerGas = scaleFee(preview.maxPriorityFeePerGas || 1_000_000_000n, activeTier.mult);
      return {
        ...preview,
        maxFeePerGas,
        maxPriorityFeePerGas,
        fee: (preview.gas || 120000n) * maxFeePerGas,
      };
    }
    const baseFee = BigInt(preview.fee || 0n);
    const fee = scaleFee(baseFee, activeTier.mult);
    const maxFeePerGas = preview.maxFeePerGas ? scaleFee(preview.maxFeePerGas, activeTier.mult) : undefined;
    const maxPriorityFeePerGas = preview.maxPriorityFeePerGas ? scaleFee(preview.maxPriorityFeePerGas, activeTier.mult) : undefined;
    return {
      ...preview,
      fee,
      ...(maxFeePerGas !== undefined ? { maxFeePerGas } : {}),
      ...(maxPriorityFeePerGas !== undefined ? { maxPriorityFeePerGas } : {}),
    };
  }, [preview, activeTier.mult]);

  const submit = () => run(async () => {
    const targetPreview = adjustedPreview || preview;
    if (!targetPreview) throw new Error('Preview is not available.');
    const sessionPass = typeof CryptoMod?.getSessionPassword === 'function' ? (CryptoMod.getSessionPassword() ?? '') : '';
    const tx = await confirmSend(network, targetPreview, sessionPass);
    if (tx) {
      onSent?.({
        ...tx,
        to: targetPreview.kind === 'erc20' ? targetPreview.recipient : (tx.to || targetPreview.to),
        value: targetPreview.kind === 'erc20' ? 0n : targetPreview.value,
        fee: targetPreview.fee,
      });
    }
  });

  const coin = v => `${fmtSend(fromUnits(v))} ${nativeSymbol}`;
  const reviewRecipient = adjustedPreview?.kind === 'erc20'
    ? adjustedPreview.recipient
    : adjustedPreview?.to;
  const reviewFeeWei = BigInt(adjustedPreview?.fee || 0n);
  const reviewTotalWei = adjustedPreview?.kind === 'erc20'
    ? reviewFeeWei
    : BigInt(adjustedPreview?.value || 0n) + reviewFeeWei;

  const reviewBalanceWei = toWeiBigInt(adjustedPreview?.balance ?? preview?.balance ?? balanceWei ?? balance) ?? liveBalanceWei;
  const insufficientForFee =
    step === 'review' &&
    adjustedPreview &&
    reviewBalanceWei !== null &&
    reviewTotalWei > reviewBalanceWei;

  const amountExceedsBalance = useMemo(() => {
    if (step !== 'amount' || selectedAsset?.kind === 'erc20' || liveBalanceWei === null) return false;
    const clean = amount.replace(/\.$/, '');
    if (!clean || Number(clean) <= 0) return false;
    try {
      return parseUnits(clean, 18) >= liveBalanceWei;
    } catch {
      return false;
    }
  }, [step, selectedAsset, liveBalanceWei, amount]);

  const combinedWarning =
    error ||
    rpcError ||
    (insufficientForFee
      ? `Cannot send: balance is not enough after deducting the ${nativeSymbol} network fee.`
      : amountExceedsBalance
        ? `Warning: cannot send full balance because a ${nativeSymbol} reserve is needed for the network fee.`
        : '');

  const status = (
    <>
      {busy && <ActivityIndicator color={C.text} />}
      {!!combinedWarning && <Text style={[T.body, { color: C.fail, textAlign: 'center' }]}>{combinedWarning}</Text>}
    </>
  );

  const networkContacts = (Array.isArray(contacts) ? contacts : []).filter(c => c.chainId === network?.id);
  const recentItems = useMemo(() => {
    const map = new Map();
    (Array.isArray(recentRecipients) ? recentRecipients : []).forEach(item => {
      const addr = String(item?.address || '').trim();
      if (!addr) return;
      const key = addr.toLowerCase();
      const contactMatch = networkContacts.find(c => String(c.address || '').toLowerCase() === key);
      const prev = map.get(key);
      const time = Number(item?.time || prev?.time || 0);
      map.set(key, {
        address: addr,
        label: contactMatch?.label || item?.label || prev?.label || '',
        time: Math.max(time, Number(prev?.time || 0)),
      });
    });
    return Array.from(map.values())
      .sort((a, b) => b.time - a.time)
      .slice(0, 6);
  }, [recentRecipients, networkContacts]);

  const cleanAmount = amount.replace(/\.$/, '');
  const canContinueAmount = !busy && !rpcError && !!to && !!cleanAmount && Number(cleanAmount) > 0;

  const title = scanning
    ? 'Scan QR'
    : step === 'token'
      ? 'Select Token'
      : step === 'review'
        ? 'Review send'
        : step === 'amount'
          ? `Send ${selectedAsset?.symbol || nativeSymbol}`
          : selectedAsset?.symbol || 'Select recipient';

  const handleBack = scanning
    ? () => setScanning(false)
    : step === 'review'
      ? () => { setPreview(null); setShowTechDetails(false); setStep('amount'); setError(''); }
      : step === 'amount'
        ? () => { setStep('recipient'); setError(''); }
        : step === 'recipient'
          ? () => { setStep('token'); setError(''); }
          : null;

  const rightAction = !scanning && step === 'recipient' ? (
    <IconButton icon={ScanLine} label="Scan QR" disabled={busy} onPress={() => { setError(''); setScanning(true); }} />
  ) : null;

  const selectedBalanceLabel =
    selectedAsset?.kind === 'erc20'
      ? `${fmtTokenUnits(tokenBalances[String(selectedAsset.address || '').toLowerCase()], selectedAsset.decimals)} ${selectedAsset.symbol} available`
      : liveBalanceWei !== null
        ? `${fmtSend(fromUnits(liveBalanceWei))} ${nativeSymbol} available`
        : networkName;

  return (
    <Sheet
      title={title}
      busy={busy}
      locked={locked}
      scrollable={!scanning && (step === 'token' || step === 'recipient')}
      onClose={onClose}
      onBack={handleBack}
      rightAction={rightAction}
    >
      {scanning ? (
        <Scanner onScan={scanned} onCancel={() => setScanning(false)} />
      ) : step === 'token' ? (
        <View style={{ gap: 10 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              borderWidth: 1,
              borderColor: C.line,
              borderRadius: R.tile + 2,
              backgroundColor: C.surface,
              paddingHorizontal: 12,
              minHeight: 48,
            }}
          >
            <Search size={16} color={C.sub} />
            <TextInput
              style={[T.body, { flex: 1 }]}
              value={searchToken}
              onChangeText={setSearchToken}
              placeholder="Search..."
              placeholderTextColor={C.sub}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          <Card style={{ paddingVertical: 4 }}>
            {tokenOptions.map((item, idx) => (
              <Tap
                key={item.key}
                onPress={() => {
                  setSelectedAsset(item);
                  setAmount('');
                  setError('');
                  setStep('recipient');
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingVertical: 12,
                  paddingHorizontal: 4,
                  borderBottomWidth: idx === tokenOptions.length - 1 ? 0 : 1,
                  borderColor: C.line,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                  <View
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 19,
                      backgroundColor: C.soft,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={[T.micro, { color: C.text }]}>{initials(item.symbol)}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={T.btn}>{item.name}</Text>
                    <Text style={T.micro}>{item.symbol}</Text>
                  </View>
                </View>
                <Text style={T.data}>{item.balanceLabel}</Text>
              </Tap>
            ))}
          </Card>
        </View>
      ) : step === 'review' && adjustedPreview ? (
        <View style={{ flex: 1, gap: 12 }}>
          <ScrollView
            scrollEnabled={!busy}
            contentContainerStyle={{ gap: 12, paddingBottom: 6 }}
            showsVerticalScrollIndicator={false}
          >
            <View style={{ alignItems: 'center', gap: 4, paddingVertical: 4 }}>
              <Text style={T.micro}>You are sending</Text>
              <Text style={T.hero} numberOfLines={1} adjustsFontSizeToFit>
                {adjustedPreview.kind === 'erc20'
                  ? `${adjustedPreview.amountLabel} ${adjustedPreview.symbol}`
                  : coin(adjustedPreview.value)}
              </Text>
              {!!recipientLabel && (
                <Text style={[T.micro, { color: C.sub, textTransform: 'none', letterSpacing: 0 }]}>
                  {`To ${recipientLabel}`}
                </Text>
              )}
            </View>

            <Card style={{ paddingVertical: 6, gap: 2 }}>
              <Tap
                disabled={busy}
                onPress={() => handleCopyAddress('from', adjustedPreview.from)}
                style={{ paddingVertical: 2 }}
              >
                <Row
                  label="From"
                  value={copiedKey === 'from' ? 'Copied' : short(adjustedPreview.from)}
                />
              </Tap>
              <Tap
                disabled={busy}
                onPress={() => handleCopyAddress('to', reviewRecipient)}
                style={{ paddingVertical: 2 }}
              >
                <Row
                  label="To"
                  value={copiedKey === 'to' ? 'Copied' : short(reviewRecipient)}
                />
              </Tap>
              <Row
                label="Amount"
                value={
                  adjustedPreview.kind === 'erc20'
                    ? `${adjustedPreview.amountLabel} ${adjustedPreview.symbol}`
                    : coin(adjustedPreview.value)
                }
              />
              {adjustedPreview.kind !== 'erc20' && (
                <Row label="Total" value={coin(reviewTotalWei)} />
              )}
            </Card>

            <Card style={{ paddingVertical: 10, paddingHorizontal: 12, gap: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={[T.micro, { color: C.sub }]}>Gas priority</Text>
                <Text style={[T.micro, { color: C.text }]}>{activeTier.label}</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {FEE_TIERS.map(t => {
                  const active = feeTier === t.key;
                  return (
                    <Tap
                      key={t.key}
                      disabled={busy}
                      onPress={() => setFeeTier(t.key)}
                      style={{
                        flex: 1,
                        paddingVertical: 10,
                        paddingHorizontal: 6,
                        borderRadius: R.tile,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: active ? C.soft : C.bg,
                        borderWidth: 1,
                        borderColor: active ? C.accent : C.line,
                      }}
                    >
                      <Text style={[T.btn, { fontSize: 13, color: active ? C.accent : C.text }]} numberOfLines={1}>
                        {t.label}
                      </Text>
                    </Tap>
                  );
                })}
              </View>
            </Card>

            <Card style={{ paddingVertical: 4 }}>
              <Tap
                disabled={busy}
                onPress={() => setShowTechDetails(v => !v)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingVertical: 8,
                  paddingHorizontal: 4,
                }}
              >
                <Text style={[T.micro, { color: C.sub }]}>Network details</Text>
                {showTechDetails
                  ? <ChevronDown size={16} color={C.sub} />
                  : <ChevronRight size={16} color={C.sub} />}
              </Tap>
              {showTechDetails && (
                <View style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 4 }}>
                  <Row label="Network" value={networkName} />
                  <Row label="Chain ID" value={String(adjustedPreview.chainId)} />
                  <Row label="Nonce" value={String(adjustedPreview.nonce)} />
                </View>
              )}
            </Card>

            {status}
          </ScrollView>
          <SlideToApprove
            label={busy ? 'Sending...' : insufficientForFee ? 'Insufficient fee balance' : 'Slide to approve'}
            disabled={busy || !!rpcError || insufficientForFee}
            onApprove={submit}
          />
        </View>
      ) : step === 'amount' ? (
        <>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <Text style={T.hero} numberOfLines={1}>
              {formatAmountDisplay(amount)} {selectedAsset?.symbol || nativeSymbol}
            </Text>
            <Text style={[T.micro, { color: C.sub }]}>{selectedBalanceLabel}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {PERCENTS.map(pct => (
              <Tap
                key={pct}
                disabled={busy}
                onPress={() => applyPercent(pct)}
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  borderRadius: R.tile,
                  backgroundColor: C.surface,
                  borderWidth: 1,
                  borderColor: C.line,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={T.btn}>{pct}%</Text>
              </Tap>
            ))}
          </View>
          {status}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {KEYS.map(k => (
              <Tap
                key={k}
                label={k === 'del' ? 'Delete' : k}
                disabled={busy}
                onPress={() => {
                  setError('');
                  setAmount(v => press(v, k));
                }}
                style={{ width: '33.33%', height: 56, alignItems: 'center', justifyContent: 'center' }}
              >
                {k === 'del' ? <Delete size={22} color={C.text} /> : <Text style={[T.data, { fontSize: 22, lineHeight: 28 }]}>{k}</Text>}
              </Tap>
            ))}
          </View>
          <Button accent title="Continue" disabled={!canContinueAmount} onPress={review} />
        </>
      ) : (
        <>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              borderWidth: 1,
              borderColor: C.line,
              borderRadius: R.tile + 2,
              backgroundColor: C.surface,
              paddingLeft: 14,
              paddingRight: 6,
              minHeight: 54,
            }}
          >
            <TextInput
              style={[T.data, { flex: 1, minHeight: 44 }]}
              value={to}
              onChangeText={v => { setTo(v); setRecipientLabel(''); }}
              placeholder="To: username or address"
              placeholderTextColor={C.sub}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Tap
              disabled={busy}
              onPress={handlePaste}
              style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: R.tile, backgroundColor: C.soft }}
            >
              <Text style={T.btn}>Paste</Text>
            </Tap>
          </View>

          {!!to.trim() && (
            <Button accent title="Next" disabled={busy} onPress={continueFromRecipient} />
          )}

          {recentItems.length > 0 && (
            <View style={{ gap: 8, marginTop: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Clock size={14} color={C.sub} />
                <Text style={[T.micro, { color: C.sub, letterSpacing: 1 }]}>Recently Used</Text>
              </View>
              <Card style={{ paddingVertical: 4 }}>
                {recentItems.map((item, i) => (
                  <Tap
                    key={`${item.address}-${i}`}
                    disabled={busy}
                    onPress={() => selectRecipient(item.address, item.label)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 4 }}
                  >
                    <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={[T.micro, { color: C.text }]}>{initials(item.label || short(item.address))}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={T.btn}>{item.label || short(item.address)}</Text>
                      <Text style={[T.data, { color: C.sub }]}>{formatUsedAgo(item.time)}</Text>
                    </View>
                  </Tap>
                ))}
              </Card>
            </View>
          )}

          {networkContacts.length > 0 && (
            <View style={{ gap: 8, marginTop: 4 }}>
              <Text style={[T.micro, { color: C.sub, letterSpacing: 1 }]}>ADDRESS BOOK</Text>
              <Card style={{ paddingVertical: 4 }}>
                {networkContacts.map((c, i) => (
                  <Tap
                    key={`${c.address}-${i}`}
                    onPress={() => selectRecipient(c.address, c.label)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 4 }}
                  >
                    <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={[T.micro, { color: C.text }]}>{initials(c.label)}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={T.btn}>{c.label}</Text>
                      <Text style={[T.data, { color: C.sub }]}>{short(c.address)}</Text>
                    </View>
                  </Tap>
                ))}
              </Card>
            </View>
          )}

          {status}
        </>
      )}
    </Sheet>
  );
}