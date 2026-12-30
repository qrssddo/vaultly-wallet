export function short(addr = '') {
  const s = String(addr || '');
  if (s.length <= 12) return s;
  return `${s.slice(0, 6)}...${s.slice(-4)}`;
}

export function fromUnits(wei, decimals = 18) {
  if (wei == null) return '0';
  try {
    const big = typeof wei === 'bigint' ? wei : BigInt(String(wei));
    const dec = Math.max(0, Math.min(36, Number(decimals ?? 18)));
    const neg = big < 0n;
    const abs = neg ? -big : big;
    if (dec === 0) return `${neg ? '-' : ''}${abs.toString()}`;
    const base = 10n ** BigInt(dec);
    const whole = abs / base;
    const frac = (abs % base).toString().padStart(dec, '0');
    return `${neg ? '-' : ''}${whole.toString()}.${frac}`;
  } catch {
    return '0';
  }
}

export function toUnits(raw, decimals = 18) {
  if (raw == null) return 0n;
  if (typeof raw === 'bigint') return raw > 0n ? raw : 0n;
  try {
    const dec = Math.max(0, Math.min(18, Number(decimals ?? 18)));
    let str = String(raw).trim().replace(',', '.');
    if (!str || str === '.' || str.startsWith('-')) return 0n;
    if (/e/i.test(str)) {
      const n = Number(str);
      if (!Number.isFinite(n) || n <= 0) return 0n;
      str = n.toFixed(dec);
    }
    if (!/^\d+(?:\.\d+)?$/.test(str)) return 0n;
    const [intPart = '0', fracPart = ''] = str.split('.');
    if (fracPart.length > dec) return 0n;
    const paddedFrac = fracPart.padEnd(dec, '0');
    const base = 10n ** BigInt(dec);
    return BigInt(intPart || '0') * base + BigInt(paddedFrac || '0');
  } catch {
    return 0n;
  }
}

export function formatDecimals(raw, maxDecimals = 4, { keepTrailingZeros = false } = {}) {
  const str = String(raw ?? '').trim().replace(',', '.');
  if (!str || str === '.') return '0';

  const neg = str.startsWith('-');
  const unsigned = neg ? str.slice(1) : str;

  let normalized = unsigned;
  if (/e/i.test(unsigned)) {
    const n = Number(unsigned);
    if (!Number.isFinite(n)) return '0';
    normalized = n.toFixed(Math.min(18, Math.max(0, maxDecimals)));
  }

  const [intRaw = '0', fracRaw = ''] = normalized.split('.');
  const intClean = intRaw.replace(/^0+(?=\d)/, '') || '0';
  const dec = Math.max(0, Math.min(18, Number(maxDecimals)));

  if (dec === 0) return `${neg && intClean !== '0' ? '-' : ''}${intClean}`;

  const fracSlice = fracRaw.padEnd(dec, '0').slice(0, dec);
  if (keepTrailingZeros) {
    const out = `${intClean}.${fracSlice}`;
    return neg ? `-${out}` : out;
  }

  const fracTrimmed = fracSlice.replace(/0+$/, '');
  const out = fracTrimmed ? `${intClean}.${fracTrimmed}` : intClean;
  return neg && out !== '0' ? `-${out}` : out;
}

export function fmtSwap(raw) {
  return formatDecimals(raw, 4, { keepTrailingZeros: false });
}

export function fmtSend(raw) {
  return formatDecimals(raw, 6, { keepTrailingZeros: false });
}

export function fmtBalance(raw, decimals = 18, maxDecimals = 4) {
  const val = typeof raw === 'bigint' || /^\d+$/.test(String(raw ?? ''))
    ? fromUnits(raw, decimals)
    : raw;
  return formatDecimals(val, maxDecimals, { keepTrailingZeros: false });
}