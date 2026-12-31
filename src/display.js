import { formatGwei } from 'viem';
import { fromUnits } from './tx/format';

const trim4 = text => {
  const [whole,frac=''] = text.split('.');
  const cut = frac.slice(0,4).replace(/0+$/,'');
  return cut ? `${whole}.${cut}` : whole;
};
export const fmtBalance = wei => wei>0n && wei<10n**14n ? '< 0.0001' : trim4(fromUnits(wei));
export const fmtGwei = wei => wei==null ? '-' : wei>0n && wei<100000n ? '< 0.0001 gwei' : `${trim4(formatGwei(wei))} gwei`;
