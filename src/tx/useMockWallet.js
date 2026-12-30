import { toUnits } from './format';
const PEER = '0x1111111111111111111111111111111111111111';
const txs = [['success','receive','0.5'],['pending','send','0.01'],['failed','send','0.2']].map(([status,type,v],i)=>(
  {hash:'0xmock'+(i+1),chainId:11155111,type,peer:PEER,value:toUnits(v),status}));
export const useMockWallet = () => ({txs});
