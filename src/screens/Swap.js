import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { ArrowLeft, ArrowUpDown, RefreshCw } from 'lucide-react-native';
import { C, R, T } from '../theme';
import { Button, Card, IconButton, Tap, Text, TextInput, s } from '../ui';
import { formatDecimals } from '../tx/format';
import { buildSwapTx, getChainSwapConfig } from '../tx/swap';
import { confirmSend } from '../tx/send';
import { getSessionPassword, signTransactionSession } from '../crypto';
import { createRpc } from '../rpc/client';
import { fetchErc20Balances } from '../rpc/erc20';

function sanitizeDecimalInput(raw) {
  let v = String(raw ?? '').replace(/,/g, '.').replace(/[^0-9.]/g, '');
  const firstDot = v.indexOf('.');
  if (firstDot !== -1) {
    const head = v.slice(0, firstDot + 1);
    const tail = v.slice(firstDot + 1).replace(/\./g, '');
    v = head + tail;
  }
  if (v.startsWith('.')) v = `0${v}`;
  return v;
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

function weiToDecimalString(wei, decimals = 18, maxFrac = 4) {
  const big = toBigIntOrZero(wei);
  const dec = Math.max(0, Math.min(36, Number(decimals ?? 18)));
  if (dec === 0) return big.toString();
  const base = 10n ** BigInt(dec);
  const whole = big / base;
  const frac = String(big % base).padStart(dec, '0');
  return formatDecimals(`${whole.toString()}.${frac}`, maxFrac);
}

function decimalToWei(input, decimals = 18) {
  const clean = sanitizeDecimalInput(input);
  if (!clean || clean === '.') return 0n;
  const [wholePart = '0', fracPart = ''] = clean.split('.');
  const dec = Math.max(0, Math.min(36, Number(decimals ?? 18)));
  const paddedFrac = fracPart.slice(0, dec).padEnd(dec, '0');
  try {
    return BigInt(wholePart || '0') * 10n ** BigInt(dec) + BigInt(paddedFrac || '0');
  } catch {
    return 0n;
  }
}

async function fetchNativeBalanceRpc(network, address) {
  const rpcUrl = network?.rpcUrl || network?.rpc || network?.url;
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
  if (json?.result == null) return null;
  return toBigIntOrZero(json.result);
}

export default function Swap({
  network,
  address,
  chain,
  balanceWei,
  onBack,
  onSent,
}) {
  const chainId = Number(network?.chainId ?? network?.id);
  const rpcUrl = network?.rpcUrl || network?.rpc || network?.url || '';
  const wethAddr = useMemo(() => {
    try {
      return getChainSwapConfig(chainId)?.weth || '';
    } catch {
      return '';
    }
  }, [chainId]);

  const chainRef = useRef(chain);
  chainRef.current = chain;
  const networkRef = useRef(network);
  networkRef.current = network;

  const nativeSymbol = network?.symbol || 'ETH';
  const [direction, setDirection] = useState('wrap');
  const [amount, setAmount] = useState('');
  const [rpcEthBalance, setRpcEthBalance] = useState(null);
  const [wethBalance, setWethBalance] = useState(0n);
  const [loadingBal, setLoadingBal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const hookEthRaw = balanceWei ?? chain?.data?.balance;
  const ethBalance =
    hookEthRaw !== undefined && hookEthRaw !== null
      ? toBigIntOrZero(hookEthRaw)
      : toBigIntOrZero(rpcEthBalance);

  const sellSymbol = direction === 'wrap' ? nativeSymbol : 'WETH';
  const buySymbol = direction === 'wrap' ? 'WETH' : nativeSymbol;
  const sellBalance = direction === 'wrap' ? ethBalance : wethBalance;
  const buyBalance = direction === 'wrap' ? wethBalance : ethBalance;

  const refreshBalances = useCallback(
    async ({ triggerHookRefresh = false } = {}) => {
      const activeNet = networkRef.current;
      if (!activeNet || !address) return;
      setLoadingBal(true);
      try {
        if (triggerHookRefresh) {
          chainRef.current?.refresh?.();
        }
        const nativePromise = rpcUrl
          ? fetchNativeBalanceRpc(activeNet, address).catch(() => null)
          : Promise.resolve(null);
        const wethPromise = wethAddr
          ? fetchErc20Balances(activeNet, [{ address: wethAddr, symbol: 'WETH', decimals: 18 }], address).catch(
              () => ({})
            )
          : Promise.resolve({});

        const [nativeBal, wethRes] = await Promise.all([nativePromise, wethPromise]);
        if (nativeBal != null) setRpcEthBalance(nativeBal);
        if (wethAddr) {
          const key = String(wethAddr).toLowerCase();
          setWethBalance(toBigIntOrZero(wethRes?.[key]));
        }
      } finally {
        setLoadingBal(false);
      }
    },
    [address, rpcUrl, wethAddr]
  );

  useEffect(() => {
    refreshBalances({ triggerHookRefresh: false });
  }, [refreshBalances]);

  const handleAmountChange = val => {
    setErrorMsg('');
    setAmount(sanitizeDecimalInput(val));
  };

  const handleMax = () => {
    setErrorMsg('');
    if (direction === 'wrap') {
      const reserve = 200000000000000n;
      const usable = ethBalance > reserve ? ethBalance - reserve : 0n;
      setAmount(weiToDecimalString(usable, 18, 6));
    } else {
      setAmount(weiToDecimalString(wethBalance, 18, 6));
    }
  };

  const toggleDirection = () => {
    setErrorMsg('');
    setDirection(d => (d === 'wrap' ? 'unwrap' : 'wrap'));
  };

  const amountWei = useMemo(() => decimalToWei(amount, 18), [amount]);
  const canSubmit = Boolean(address && wethAddr && amountWei > 0n && amountWei <= sellBalance && !submitting);

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const activeNet = networkRef.current;
      const built = buildSwapTx({
        chainId,
        fromSymbol: sellSymbol,
        toSymbol: buySymbol,
        amount,
        wethAddress: wethAddr,
      });

      const rpc = createRpc(activeNet);
      const [nonce, fees] = await rpc.use(c =>
        Promise.all([
          c.getTransactionCount({ address, blockTag: 'pending' }),
          c.estimateFeesPerGas().catch(() => ({})),
        ])
      );

      const password = typeof getSessionPassword === 'function' ? getSessionPassword() || '' : '';
      const preview = {
        from: address,
        to: built.to,
        value: built.value,
        data: built.data,
        chainId,
        nonce: Number(nonce),
        gas: built.gas || 120000n,
        maxFeePerGas: fees?.maxFeePerGas ?? 2_000_000_000n,
        maxPriorityFeePerGas: fees?.maxPriorityFeePerGas ?? 1_000_000_000n,
        balance: ethBalance,
        createdAt: Date.now(),
      };

      let txResult = null;
      if (typeof confirmSend === 'function') {
        txResult = await confirmSend(activeNet, preview, password);
      } else {
        const raw = await signTransactionSession({
          type: 'eip1559',
          from: address,
          to: built.to,
          value: built.value,
          data: built.data,
          chainId,
          nonce: Number(nonce),
          gas: preview.gas,
          maxFeePerGas: preview.maxFeePerGas,
          maxPriorityFeePerGas: preview.maxPriorityFeePerGas,
        });
        if (!raw) throw new Error('Vault locked. Unlock again to sign.');
        const hash = await rpc.use(c => c.sendRawTransaction({ serializedTransaction: raw }));
        txResult = { hash, chainId: activeNet?.id, from: address, to: built.to, value: built.value.toString(), status: 'pending' };
      }

      const hash = typeof txResult === 'string' ? txResult : txResult?.hash;
      if (!hash) throw new Error('Transaction did not return a hash.');

      onSent?.({
        hash,
        to: built.to,
        from: address,
        chainId: activeNet?.id,
        value: built.value.toString(),
        status: 'pending',
        type: 'swap',
        mode: built.mode,
        fromSymbol: sellSymbol,
        toSymbol: buySymbol,
        amountInLabel: `${amount} ${sellSymbol}`,
        amountOutLabel: `${amount} ${buySymbol}`,
      });
    } catch (e) {
      setErrorMsg(e?.shortMessage || e?.message || 'Transaction failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      <View style={[s.row, { borderBottomWidth: 0, justifyContent: 'space-between', paddingVertical: 2 }]}>
        <IconButton icon={ArrowLeft} label="Back" onPress={() => onBack?.()} />
        <Text style={T.h2}>Wrap / Unwrap</Text>
        <IconButton icon={RefreshCw} label="Refresh" onPress={() => refreshBalances({ triggerHookRefresh: true })} />
      </View>

      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[T.micro, { textTransform: 'none', letterSpacing: 0 }]}>SELL</Text>
          <Tap onPress={handleMax} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={[T.micro, { textTransform: 'none', letterSpacing: 0 }]}>
              {loadingBal && hookEthRaw == null ? 'MAX: ...' : `MAX: ${weiToDecimalString(sellBalance, 18, 4)}`}
            </Text>
          </Tap>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <View
            style={{
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderRadius: R.tile,
              backgroundColor: C.soft,
              borderWidth: 1,
              borderColor: C.line,
            }}
          >
            <Text style={T.btn}>{sellSymbol}</Text>
          </View>

          <TextInput
            value={amount}
            onChangeText={handleAmountChange}
            placeholder="0"
            placeholderTextColor={C.sub}
            keyboardType="decimal-pad"
            style={[T.hero, { flex: 1, textAlign: 'right', fontSize: 30, lineHeight: 36 }]}
          />
        </View>
      </Card>

      <View style={{ alignItems: 'center', marginVertical: -6, zIndex: 2 }}>
        <IconButton icon={ArrowUpDown} label="Switch wrap and unwrap" onPress={toggleDirection} />
      </View>

      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[T.micro, { textTransform: 'none', letterSpacing: 0 }]}>BUY</Text>
          <Text style={[T.micro, { textTransform: 'none', letterSpacing: 0 }]}>
            {loadingBal ? 'BALANCE: ...' : `BALANCE: ${weiToDecimalString(buyBalance, 18, 4)}`}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <View
            style={{
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderRadius: R.tile,
              backgroundColor: C.soft,
              borderWidth: 1,
              borderColor: C.line,
            }}
          >
            <Text style={T.btn}>{buySymbol}</Text>
          </View>

          <Text style={[T.hero, { flex: 1, textAlign: 'right', fontSize: 30, lineHeight: 36 }]} numberOfLines={1}>
            {amount || '0'}
          </Text>
        </View>
      </Card>

      <Card style={{ paddingVertical: 12 }}>
        <Text style={[T.micro, { textTransform: 'none', letterSpacing: 0 }]}>
          {`1:1 DIRECT WRAP/UNWRAP ON CHAIN ${chainId || ''}`}
        </Text>
      </Card>

      {amountWei > sellBalance && (
        <Text style={[T.body, { color: C.fail }]}>{`Insufficient ${sellSymbol} balance.`}</Text>
      )}

      {!!errorMsg && (
        <Text style={[T.body, { color: C.fail }]}>{errorMsg}</Text>
      )}

      <Button
        title={submitting ? 'Submitting...' : direction === 'wrap' ? `Wrap ${nativeSymbol} to WETH` : `Unwrap WETH to ${nativeSymbol}`}
        onPress={handleSubmit}
        disabled={!canSubmit}
      />

      {submitting && <ActivityIndicator size="small" color={C.accent} />}
    </View>
  );
}