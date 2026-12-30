import { isAddress, getAddress, zeroAddress } from 'viem';
import { toUnits } from './format';

// Menerima 0x... atau URI EIP-681 (ethereum:0x...@chainId). Transfer token/parameter lain ditolak.
export function parseTarget(text, chainId) {
  let target = text.trim();
  if (target.startsWith('ethereum:')) {
    const m = /^ethereum:(0x[0-9a-fA-F]{40})(?:@(\d+))?$/.exec(target);
    if (!m) throw new Error('This payment URI is not supported. Paste the address instead.');
    if (m[2] && Number(m[2])!==chainId) throw new Error(`This request is for chain ${m[2]}, but the active network is ${chainId}. Cross-chain transfers are not supported.`);
    target = m[1];
  }
  if (!isAddress(target) || target===zeroAddress) throw new Error('Invalid address (check the format and EIP-55 checksum).');
  return getAddress(target);
}
export function validateInput(to, amount, chainId) {
  const target = parseTarget(to, chainId);
  const value = toUnits(amount);
  if (!value) throw new Error('Amount must be greater than 0, with at most 18 decimals.');
  return {to:target, value};
}
export function assertFunds(balance, value, fee) {
  if (value+fee>balance) throw new Error('Insufficient balance for the amount plus estimated fee.');
}
export function assertSameChain(previewChainId, activeChainId) {
  if (previewChainId!==activeChainId) throw new Error('This preview is for another network. Create a new one.');
}
