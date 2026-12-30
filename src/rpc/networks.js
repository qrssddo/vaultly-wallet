import { defineChain } from 'viem';
import { sepolia, baseSepolia } from 'viem/chains';
import { DEV_TOOLS } from '../config';
import { TESTNETS, isTestnet } from './testnets';

// Harus ditulis statis agar Expo bisa menyisipkan nilainya. EXPO_PUBLIC_* ikut masuk APK: bukan rahasia.
const pick = (env, chain) => {
  const url = env?.trim() || chain.rpcUrls.default.http[0];
  return url.startsWith('https://') ? url : null;
};
const make = (chain, name, env) => ({ id:chain.id, name, symbol:chain.nativeCurrency.symbol, chain, rpcUrl:pick(env,chain), opStack:!!TESTNETS[chain.id].opStack });

export const PRIMARY = [sepolia.id, baseSepolia.id];
export const NETWORKS = [
  make(sepolia, 'Sepolia', process.env.EXPO_PUBLIC_SEPOLIA_RPC_URL),
  make(baseSepolia, 'Base Sepolia', process.env.EXPO_PUBLIC_BASE_SEPOLIA_RPC_URL),
];

const LOCAL = /^http:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)[\d.]*(:\d+)?(\/|$)/;

export function buildNetwork({chainId, name, rpcUrl, explorer}) {
  const id = Number(chainId), url = (rpcUrl||'').trim(), scan = (explorer||'').trim().replace(/\/+$/,'');
  if (!isTestnet(id)) throw new Error('Only supported testnet chain IDs can be added.');
  if (PRIMARY.includes(id)) throw new Error('This network is already built in.');
  if (!url.startsWith('https://') && !(DEV_TOOLS && LOCAL.test(url))) throw new Error('The RPC endpoint must use https.');
  if (scan && !scan.startsWith('https://')) throw new Error('The explorer URL must use https.');
  const info = TESTNETS[id], label = (name||'').trim() || info.name;
  const chain = defineChain({ id, name:label, testnet:true,
    nativeCurrency:{name:info.symbol,symbol:info.symbol,decimals:18}, rpcUrls:{default:{http:[url]}},
    ...(scan ? {blockExplorers:{default:{name:'Explorer',url:scan}}} : {}),
    ...(info.opStack ? {contracts:{gasPriceOracle:{address:'0x420000000000000000000000000000000000000F'}}} : {}) });
  return { id, name:label, symbol:info.symbol, chain, rpcUrl:url, opStack:!!info.opStack };
}

// NETWORKS adalah registri bersama: hook lama membacanya langsung
export function setCustomNetworks(saved) {
  const built = [];
  for (const item of saved) {
    try { const n = buildNetwork(item); if (!built.some(x=>x.id===n.id)) built.push(n); } catch {}
  }
  NETWORKS.splice(PRIMARY.length, NETWORKS.length, ...built);
}
