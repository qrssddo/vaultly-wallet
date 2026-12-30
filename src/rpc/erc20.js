import { parseAbi, encodeFunctionData, getAddress, isAddress } from 'viem';
import { createRpc } from './client';
import { readCache, writeCache } from '../storage/cache';

const ERC20_ABI = parseAbi([
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function balanceOf(address owner) view returns (uint256)',
  'function transfer(address to, uint256 amount) returns (bool)',
]);

const tokenStorageKey = (chainId, address) =>
  `erc20:${Number(chainId)}:${String(address || '').toLowerCase()}`;

export async function loadCustomTokens(chainId, address) {
  if (!chainId || !address) return [];
  const raw = await readCache(tokenStorageKey(chainId, address));
  return Array.isArray(raw) ? raw : [];
}

export async function saveCustomTokens(chainId, address, tokens) {
  if (!chainId || !address) return;
  const clean = (Array.isArray(tokens) ? tokens : []).slice(0, 25);
  await writeCache(tokenStorageKey(chainId, address), clean);
}

export async function inspectErc20Token(network, tokenAddress, ownerAddress) {
  const rawAddr = String(tokenAddress || '').trim();
  if (!isAddress(rawAddr)) throw new Error('Invalid ERC-20 contract address.');
  const address = getAddress(rawAddr);
  const rpc = createRpc(network);

  const [symbol, decimals, name] = await Promise.all([
    rpc.use(c => c.readContract({ address, abi: ERC20_ABI, functionName: 'symbol' })).catch(() => 'TKN'),
    rpc.use(c => c.readContract({ address, abi: ERC20_ABI, functionName: 'decimals' })).catch(() => 18),
    rpc.use(c => c.readContract({ address, abi: ERC20_ABI, functionName: 'name' })).catch(() => 'Token'),
  ]);

  let balance = 0n;
  if (ownerAddress && isAddress(ownerAddress)) {
    balance = await rpc
      .use(c =>
        c.readContract({
          address,
          abi: ERC20_ABI,
          functionName: 'balanceOf',
          args: [getAddress(ownerAddress)],
        })
      )
      .catch(() => 0n);
  }

  return {
    address,
    symbol: String(symbol || 'TKN').slice(0, 12),
    name: String(name || 'Token').slice(0, 32),
    decimals: Number(decimals ?? 18),
    balance,
  };
}

export async function fetchErc20Balances(network, tokens, ownerAddress) {
  if (!ownerAddress || !isAddress(ownerAddress) || !Array.isArray(tokens) || !tokens.length) {
    return {};
  }
  const owner = getAddress(ownerAddress);
  const rpc = createRpc(network);
  const entries = await Promise.all(
    tokens.map(async t => {
      const addr = String(t?.address || '').trim();
      if (!isAddress(addr)) return [addr.toLowerCase(), null];
      const checksumAddr = getAddress(addr);
      try {
        const bal = await rpc.use(c =>
          c.readContract({
            address: checksumAddr,
            abi: ERC20_ABI,
            functionName: 'balanceOf',
            args: [owner],
          })
        );
        return [checksumAddr.toLowerCase(), bal];
      } catch {
        return [checksumAddr.toLowerCase(), null];
      }
    })
  );
  return Object.fromEntries(entries);
}

export function encodeErc20Transfer(toAddress, amountBigInt) {
  if (!isAddress(toAddress)) throw new Error('Invalid recipient address.');
  return encodeFunctionData({
    abi: ERC20_ABI,
    functionName: 'transfer',
    args: [getAddress(toAddress), BigInt(amountBigInt)],
  });
}