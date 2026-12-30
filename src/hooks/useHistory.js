import { useState, useEffect, useRef, useCallback } from 'react';
import { fetchHistory } from '../rpc/history';
import { readCache, writeCache, historyKey } from '../storage/cache';

export function useHistory(chainId, address, balance) {
  const key = address ? historyKey('remote',chainId,address) : '';
  const latest = useRef(0);
  const [state,setState] = useState({key:'',items:[]});

  const refresh = useCallback(async () => {
    const id = ++latest.current; // guard ganti jaringan/akun
    if (!key) return;
    const cache = await readCache(key);
    if (id!==latest.current) return;
    let items = cache?.items||[], note = cache?.note||null, error = null;
    setState({key,items,note,loading:true});
    const grew = cache?.balance!=null && balance!=null && balance>cache.balance;
    try {
      const fresh = await fetchHistory(chainId,address);
      if (id!==latest.current) return;
      const seen = new Set(items.map(t=>t.hash));
      const incoming = fresh.some(t=>!seen.has(t.hash)&&t.to.toLowerCase()===address.toLowerCase());
      if (incoming) note = null;
      else if (grew) note = 'Balance increased but no incoming record yet. The indexer may be behind; check the explorer.';
      items = fresh;
      writeCache(key,{items,note,balance:balance??cache?.balance});
    } catch (e) {
      error = e.message;
      if (grew) note = 'Balance increased but history could not be matched. Check the explorer.';
    }
    if (id===latest.current) setState({key,items,note,error,loading:false});
  },[key,balance]);

  useEffect(()=>{ refresh(); return ()=>{ latest.current++; }; },[refresh]);
  return {...(state.key===key?state:{items:[],loading:true}), refresh};
}
