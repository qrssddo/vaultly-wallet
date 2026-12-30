// Data publik saja. Jangan pernah menyimpan seed, private key, atau vault di sini.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

const enc = v => JSON.stringify(v,(k,x)=>typeof x==='bigint'?{$big:String(x)}:x);
const dec = s => JSON.parse(s,(k,x)=>x&&x.$big!==undefined?BigInt(x.$big):x);
export const readCache = async key => {
  try {
    let s = await AsyncStorage.getItem('vaultly:'+key);
    if (!s && (s = await AsyncStorage.getItem('sisihin:'+key))) await AsyncStorage.setItem('vaultly:'+key,s); // migrasi
    return s?dec(s):null;
  } catch { return null; }
};
export const writeCache = (key,value) => AsyncStorage.setItem('vaultly:'+key,enc(value)).catch(()=>{});
export const historyKey = (kind,chainId,address) => `${kind}:${chainId}:${address.toLowerCase()}`;
// URL RPC bisa memuat API key, jadi disimpan di SecureStore
export const loadRpc = async id => await SecureStore.getItemAsync('vaultly.rpc.'+id) || SecureStore.getItemAsync('sisihin.rpc.'+id);
export const saveRpc = async (id,url) => {
  await SecureStore.deleteItemAsync('sisihin.rpc.'+id);
  return url ? SecureStore.setItemAsync('vaultly.rpc.'+id,url) : SecureStore.deleteItemAsync('vaultly.rpc.'+id);
};
// Jaringan tambahan: URL bisa memuat API key, jadi di SecureStore
export const loadNetworks = async () => { try { return JSON.parse(await SecureStore.getItemAsync('vaultly.networks')||'[]'); } catch { return []; } };
export const saveNetworks = list => SecureStore.setItemAsync('vaultly.networks',JSON.stringify(list));
