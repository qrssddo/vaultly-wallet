import { isAddress, getAddress, zeroAddress } from 'viem';
import { toUnits } from './format';

export function parseTarget(text, expectedChainId) {
  let target = String(text ?? '').trim();
  if (!target) {
    throw new Error('Invalid address (check the format and EIP-55 checksum).');
  }

  if (/^ethereum:/i.test(target)) {
    const match = /^ethereum:(?:\/\/)?(0x[0-9a-fA-F]{40})(?:@(\d+))?(?:[?#].*)?$/i.exec(target);
    if (!match) {
      throw new Error('This payment URI is not supported. Paste the address instead.');
    }

    const numericExpected = Number(expectedChainId);
    if (
      match[2] &&
      Number.isFinite(numericExpected) &&
      numericExpected > 0 &&
      Number(match[2]) !== numericExpected
    ) {
      throw new Error(
        `This request is for chain ${match[2]}, but the active network is ${numericExpected}. Cross-chain transfers are not supported.`
      );
    }
    target = match[1];
  }

  if (!isAddress(target) || target === zeroAddress) {
    throw new Error('Invalid address (check the format and EIP-55 checksum).');
  }
  return getAddress(target);
}

export function validateInput(to, amount, chainId) {
  const target = parseTarget(to, chainId);
  const value = toUnits(amount);
  if (!value) throw new Error('Amount must be greater than 0, with at most 18 decimals.');
  return { to: target, value };
}

export function assertFunds(balance, value, fee) {
  if (value + fee > balance) {
    throw new Error('Insufficient balance for the amount plus estimated fee.');
  }
}

export function assertSameChain(previewChainId, activeChainId) {
  if (previewChainId !== activeChainId) {
    throw new Error('This preview is for another network. Create a new one.');
  }
}