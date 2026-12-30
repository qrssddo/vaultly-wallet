import { createPublicClient, http } from 'viem';

export class RpcError extends Error {}

// Pesan viem bisa memuat URL (dan API key), jadi tidak diteruskan ke UI
const clean = e => {
  if (e instanceof RpcError) return e;
  const timeout = typeof e?.walk === 'function' ? e.walk(x => x?.name === 'TimeoutError') : null;
  return new RpcError(
    timeout
      ? 'The RPC took too long to respond.'
      : 'Could not reach the RPC. Check your connection or endpoint.'
  );
};

const isChainMismatch = e =>
  e instanceof RpcError && /^Wrong network endpoint\b/.test(e.message || '');

function collectUrls(network, explicitUrl) {
  const urls = [];
  const push = u => {
    const s = String(u || '').trim();
    if (!s) return;
    if (!s.startsWith('https://') && !s.startsWith('http://')) return;
    if (!urls.includes(s)) urls.push(s);
  };
  push(explicitUrl);
  push(network?.rpcUrl);
  push(network?.rpc);
  push(network?.url);
  for (const u of network?.rpcUrls || []) push(u);
  for (const u of network?.chain?.rpcUrls?.default?.http || []) push(u);
  return urls;
}

export function createRpc(network, url = network?.rpcUrl, options = {}) {
  const urls = collectUrls(network, url);
  const clients = new Map();
  const verified = new Set();

  const getClient = async targetUrl => {
    let client = clients.get(targetUrl);
    if (!client) {
      client = createPublicClient({
        chain: network?.chain,
        transport: http(targetUrl, {
          timeout: 10000,
          retryCount: 1,
          retryDelay: 300,
          ...options,
        }),
      });
      clients.set(targetUrl, client);
    }
    if (!verified.has(targetUrl)) {
      const id = await client.getChainId();
      if (Number(id) !== Number(network?.id)) {
        throw new RpcError(`Wrong network endpoint (chainId ${id}, expected ${network?.id}).`);
      }
      verified.add(targetUrl);
    }
    return client;
  };

  const runWithFailover = async (fn, args) => {
    if (!urls.length) throw new RpcError('No valid RPC endpoint configured.');
    let lastErr = null;
    for (const targetUrl of urls) {
      try {
        const client = await getClient(targetUrl);
        return await fn(client, ...args);
      } catch (e) {
        const cleaned = clean(e);
        lastErr = cleaned;
        if (isChainMismatch(cleaned)) throw cleaned;
      }
    }
    throw lastErr || new RpcError('Could not reach the RPC. Check your connection or endpoint.');
  };

  const run = fn => (...args) => runWithFailover(fn, args);

  return {
    use: run((c, fn) => fn(c)),
    getOverview: run(async (c, address) => {
      const [balance, nonce, fees] = await Promise.all([
        address ? c.getBalance({ address }) : null,
        address ? c.getTransactionCount({ address, blockTag: 'pending' }) : null,
        c.estimateFeesPerGas(),
      ]);
      return {
        balance,
        nonce,
        maxFee: fees?.maxFeePerGas,
        priorityFee: fees?.maxPriorityFeePerGas,
      };
    }),
  };
}