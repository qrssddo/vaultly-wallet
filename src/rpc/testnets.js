// Hanya chainId di daftar ini yang boleh ditambahkan atau ditandatangani. Mainnet tidak ada di sini.
import { DEV_TOOLS } from '../config';

export const TESTNETS = {
  11155111:{name:'Sepolia',symbol:'ETH'}, 84532:{name:'Base Sepolia',symbol:'ETH',opStack:true},
  421614:{name:'Arbitrum Sepolia',symbol:'ETH'}, 11155420:{name:'Optimism Sepolia',symbol:'ETH',opStack:true},
  80002:{name:'Polygon Amoy',symbol:'POL'}, 97:{name:'BNB Testnet',symbol:'tBNB'}, 43113:{name:'Avalanche Fuji',symbol:'AVAX'},
  560048:{name:'Hoodi',symbol:'ETH'}, 59141:{name:'Linea Sepolia',symbol:'ETH'},
  1301:{name:'Unichain Sepolia',symbol:'ETH',opStack:true}, 4801:{name:'World Chain Sepolia',symbol:'ETH',opStack:true},
  ...(DEV_TOOLS ? {31337:{name:'Anvil',symbol:'ETH'}} : {}),
};
export const isTestnet = id => Object.prototype.hasOwnProperty.call(TESTNETS,id);
