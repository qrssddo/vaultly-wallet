import { encodeFunctionData, getAddress, isAddress, parseAbi, parseUnits } from 'viem';
import { createRpc } from '../rpc/client';
import { formatDecimals } from './format';

export const SWAP_CONFIG_BY_CHAIN = {
  // Sepolia
  11155111: {
    weth: getAddress('0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14'),
  },
  // Base Sepolia
  84532: {
    weth: '0x4200000000000000000000000000000000000006',
  },
};

export const TOKEN_DECIMALS = {
  ETH: 18,
  WETH: 18,
};

const WETH_ABI = parseAbi([
  'function deposit() payable',
  'function withdraw(uint256 wad)',
  'function balanceOf(address owner) view returns (uint256)',
]);

function sanitizeDecimalString(raw) {
  let s = String(raw ?? '').trim().replace(',', '.');
  if (!s) return '';
  if (/e/i.test(s)) {
    const num = Number(s);
    if (!Number.isFinite(num) || num <= 0) return '';
    s = num.toFixed(18).replace(/\.?0+$/, '');
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return '';
  return s;
}

export function getChainSwapConfig(chainId) {
  const cfg = SWAP_CONFIG_BY_CHAIN[Number(chainId)] || {};
  return {
    weth: cfg.weth && isAddress(cfg.weth) ? getAddress(cfg.weth) : '',
  };
}

export function quoteSwap({ fromSymbol = 'ETH', toSymbol = 'WETH', amount = '0' }) {
  const fromSym = String(fromSymbol || '').toUpperCase();
  const toSym = String(toSymbol || '').toUpperCase();
  const clean = sanitizeDecimalString(amount);
  const num = Number(clean);
  const validPair =
    (fromSym === 'ETH' && toSym === 'WETH') || (fromSym === 'WETH' && toSym === 'ETH');

  if (!clean || !Number.isFinite(num) || num <= 0 || !validPair) {
    return { valid: false, expectedOut: '0', minOut: '0', rawExpectedOut: 0, rawMinOut: 0, rate: 1 };
  }

  return {
    valid: true,
    rate: 1,
    rawExpectedOut: num,
    rawMinOut: num,
    expectedOut: formatDecimals(num, 4),
    minOut: formatDecimals(num, 4),
  };
}

export async function getWethBalance(network, ownerAddress, wethAddress = '') {
  const chainId = Number(network?.chainId ?? network?.id);
  const cfg = getChainSwapConfig(chainId);
  const weth = wethAddress && isAddress(wethAddress) ? getAddress(wethAddress) : cfg.weth;
  if (!weth || !ownerAddress || !isAddress(ownerAddress)) return 0n;
  const rpc = createRpc(network);
  return rpc
    .use(c =>
      c.readContract({
        address: weth,
        abi: WETH_ABI,
        functionName: 'balanceOf',
        args: [getAddress(ownerAddress)],
      })
    )
    .catch(() => 0n);
}

export function buildSwapTx({
  chainId,
  fromSymbol,
  toSymbol,
  amount,
  wethAddress = '',
}) {
  const fromSym = String(fromSymbol || '').toUpperCase();
  const toSym = String(toSymbol || '').toUpperCase();
  const cleanAmount = sanitizeDecimalString(amount);
  if (!cleanAmount) throw new Error('Enter a valid amount greater than 0.');

  const amountInWei = parseUnits(cleanAmount, 18);
  if (amountInWei <= 0n) throw new Error('Enter an amount greater than 0.');

  const cfg = getChainSwapConfig(chainId);
  const weth = wethAddress && isAddress(wethAddress) ? getAddress(wethAddress) : cfg.weth;
  if (!weth) throw new Error(`No WETH address configured for chain ${chainId}.`);

  if (fromSym === 'ETH' && toSym === 'WETH') {
    return {
      mode: 'wrap',
      needsApproval: false,
      amountInWei,
      to: weth,
      value: amountInWei,
      data: encodeFunctionData({ abi: WETH_ABI, functionName: 'deposit' }),
      gas: 120000n,
    };
  }

  if (fromSym === 'WETH' && toSym === 'ETH') {
    return {
      mode: 'unwrap',
      needsApproval: false,
      amountInWei,
      to: weth,
      value: 0n,
      data: encodeFunctionData({ abi: WETH_ABI, functionName: 'withdraw', args: [amountInWei] }),
      gas: 120000n,
    };
  }

  throw new Error('Only ETH <-> WETH wrap/unwrap is supported.');
}