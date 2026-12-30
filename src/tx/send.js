import { keccak256 } from 'viem';
import { publicActionsL2 } from 'viem/op-stack';
import { createRpc } from '../rpc/client';
import { signTransaction } from '../crypto';
import { validateInput, assertFunds, assertSameChain } from './validate';

const TTL = 60_000;
const FAST_VERIFY_MS = 10_000;
const sleep = ms => new Promise(r => setTimeout(r, ms));

function toBigInt(val, fallback = 0n) {
  if (typeof val === 'bigint') return val;
  if (val === null || val === undefined || val === '') return fallback;
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return fallback;
    return BigInt(Math.trunc(val));
  }
  const s = String(val).trim();
  if (!s) return fallback;
  if (/^0x[0-9a-fA-F]+$/.test(s)) return BigInt(s);
  if (/^-?\d+$/.test(s)) return BigInt(s);
  return fallback;
}

function resolveChainId(network, fallbackChainId) {
  const candidate = network?.chainId ?? fallbackChainId ?? network?.id;
  const num = Number(candidate);
  return Number.isFinite(num) && num > 0 ? num : Number(fallbackChainId);
}

async function estimateSafeL1Fee(client, request) {
  try {
    if (typeof client?.extend !== 'function') return 0n;
    const l2Client = client.extend(publicActionsL2());
    if (typeof l2Client?.estimateL1Fee !== 'function') return 0n;
    const raw = await l2Client.estimateL1Fee(request);
    return (toBigInt(raw, 0n) * 12n) / 10n;
  } catch {
    return 0n;
  }
}

export async function prepareSend(network, { from, to, amount }) {
  const chainId = resolveChainId(network);
  const input = validateInput(to, amount, chainId);
  const request = { account: from, to: input.to, value: input.value };
  const rpc = createRpc(network);
  if (typeof rpc?.use !== 'function') {
    throw new Error('RPC client is not available.');
  }

  return rpc.use(async c => {
    const [balance, nonce, fees, gas] = await Promise.all([
      c.getBalance({ address: from }),
      c.getTransactionCount({ address: from, blockTag: 'pending' }),
      c.estimateFeesPerGas().catch(() => ({})),
      c.estimateGas(request).catch(err => {
        throw new Error(
          err?.shortMessage ||
            err?.message ||
            'Simulation failed: insufficient balance or the recipient rejects the transfer.'
        );
      }),
    ]);

    const maxFeePerGas = toBigInt(fees?.maxFeePerGas, 2_000_000_000n);
    const maxPriorityFeePerGas = toBigInt(fees?.maxPriorityFeePerGas, 1_000_000_000n);
    const l1Fee = network?.opStack ? await estimateSafeL1Fee(c, request) : 0n;
    const gasBig = toBigInt(gas, 21000n);
    const fee = gasBig * maxFeePerGas + l1Fee;

    try {
      assertFunds(balance, input.value, fee);
    } catch (e) {
      return { error: e?.message || 'Insufficient funds.' };
    }

    return {
      from,
      ...input,
      balance,
      fee,
      createdAt: Date.now(),
      chainId,
      nonce: Number(toBigInt(nonce, 0n)),
      gas: gasBig,
      maxFeePerGas,
      maxPriorityFeePerGas,
    };
  });
}

export async function confirmSend(network, p, password) {
  if (!p) throw new Error('Preview is not available.');
  const txChainId = resolveChainId(network, p.chainId);
  assertSameChain(p.chainId, txChainId);
  if (p.createdAt && Date.now() - p.createdAt > TTL) {
    throw new Error('Preview expired. Create a new one for an accurate fee.');
  }

  const rpc = createRpc(network);
  const isFresh = Boolean(p.createdAt && Date.now() - p.createdAt <= FAST_VERIFY_MS);
  const hasCachedSnapshot = p.balance !== undefined && p.nonce !== undefined;

  let balance;
  let nonce;
  let fees = {};

  if (isFresh && hasCachedSnapshot) {
    balance = toBigInt(p.balance, 0n);
    nonce = Number(toBigInt(p.nonce, 0n));
  } else {
    [balance, nonce, fees] = await rpc.use(c => Promise.all([
      c.getBalance({ address: p.from }),
      c.getTransactionCount({ address: p.from, blockTag: 'pending' }),
      c.estimateFeesPerGas().catch(() => ({})),
    ]));
  }

  const expectedNonce = Number(toBigInt(p.nonce, nonce));
  if (Number(nonce) !== expectedNonce) {
    throw new Error('The nonce changed. Create a new preview.');
  }

  const value = toBigInt(p.value, 0n);
  const gas = toBigInt(p.gas, p.data ? 260000n : 21000n);
  const maxFeePerGas = toBigInt(p.maxFeePerGas ?? fees?.maxFeePerGas, 2_000_000_000n);
  const maxPriorityFeePerGas = toBigInt(p.maxPriorityFeePerGas ?? fees?.maxPriorityFeePerGas, 1_000_000_000n);
  const fee = toBigInt(p.fee, gas * maxFeePerGas);

  assertFunds(balance, value, fee);

  const txPayload = {
    type: 'eip1559',
    from: p.from,
    to: p.to,
    value,
    chainId: txChainId,
    nonce: expectedNonce,
    gas,
    maxFeePerGas,
    maxPriorityFeePerGas,
    ...(p.data ? { data: p.data } : {}),
  };

  if (typeof signTransaction !== 'function') {
    throw new Error('Transaction signer is not available.');
  }

  const raw = await signTransaction(password, txPayload);
  if (!raw) return null;

  const tx = {
    hash: keccak256(raw),
    chainId: txChainId,
    from: p.from,
    to: p.to,
    value,
    nonce: expectedNonce,
    status: 'pending',
  };

  try {
    await rpc.use(c => c.sendRawTransaction({ serializedTransaction: raw }));
  } catch {
    tx.note = 'Broadcast unconfirmed. Check the explorer before sending again.';
  }
  return tx;
}

export async function pollReceipt(network, hash, alive, { timeout = 180_000, interval = 1500 } = {}) {
  const rpc = createRpc(network);
  const end = Date.now() + timeout;
  let delay = Math.max(800, interval);
  while (alive() && Date.now() < end) {
    try {
      const receipt = await rpc.use(c => c.getTransactionReceipt({ hash }));
      if (receipt) return receipt.status === 'success' ? 'success' : 'failed';
    } catch {
      if (!alive()) return null;
    }
    await sleep(delay);
    delay = Math.min(3000, Math.round(delay * 1.25));
  }
  return null;
}