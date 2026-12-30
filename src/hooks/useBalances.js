// Saldo read-only jaringan yang tidak aktif, dipisah per chainId + alamat
import { useState, useEffect, useRef, useCallback } from 'react';
import { createRpc } from '../rpc/client';

export function useBalances(networks, address) {
  const [state,setState] = useState({address:null,values:{}});
  const latest = useRef(0);
  const signature = networks.map(n=>n.id+n.rpcUrl).join('|');
  const refresh = useCallback(()=>{
    const id = ++latest.current;
    setState({address,values:{}});
    if (!address) return;
    networks.forEach(async n=>{
      let value = null; // null = gagal dibaca
      try { value = await createRpc(n).use(c=>c.getBalance({address})); } catch {}
      if (id===latest.current) setState(s=>({address,values:{...s.values,[n.id]:value}}));
    });
  },[signature,address]);
  useEffect(()=>{ refresh(); return ()=>{ latest.current++; }; },[refresh]);
  return {values:state.address===address?state.values:{}, refresh};
}
