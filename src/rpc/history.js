// Riwayat read-only dari Blockscout: transaksi biasa + internal (faucet sering mengirim lewat kontrak)
const BASE = {
  11155111: process.env.EXPO_PUBLIC_SEPOLIA_HISTORY_URL || 'https://eth-sepolia.blockscout.com/api/v2',
  84532: process.env.EXPO_PUBLIC_BASE_SEPOLIA_HISTORY_URL || 'https://base-sepolia.blockscout.com/api/v2',
};
const sleep = ms => new Promise(r=>setTimeout(r,ms));

async function get(url, tries = 3) {
  for (let i=1; ; i++) {
    const abort = new AbortController(), timer = setTimeout(()=>abort.abort(),8000);
    let status;
    try {
      const res = await fetch(url,{signal:abort.signal});
      status = res.status;
      if (status===404) return {items:[]}; // alamat belum pernah terindeks
      if (res.ok) return await res.json();
    } catch {} finally { clearTimeout(timer); }
    if (i>=tries) throw new Error(status===429 ? 'Explorer API rate limit reached.' : 'Could not reach the history API.');
    await sleep(600*i);
  }
}

export async function fetchHistory(chainId, address) {
  const base = BASE[chainId];
  if (!base) throw new Error('Online history is not available on this network.');
  const [normal, internal] = await Promise.all(['transactions','internal-transactions'].map(p=>get(`${base}/addresses/${address}/${p}`)));
  const map = new Map();
  for (const x of [...normal.items, ...internal.items]) {
    const hash = x.hash || x.transaction_hash, from = x.from?.hash, to = x.to?.hash || x.created_contract?.hash;
    if (!hash || !from || !to) continue;
    const value = BigInt(x.value||0);
    const status = x.transaction_hash ? (x.success===false?'failed':'success')
      : x.status==='ok' ? 'success' : x.status==='error' ? 'failed' : 'pending';
    const old = map.get(hash);
    if (old && (value===0n || old.value>0n)) continue;
    map.set(hash,{hash,chainId,from,to,value,status,nonce:x.nonce??old?.nonce,time:Date.parse(x.timestamp)||0});
  }
  return [...map.values()];
}

export function mergeHistory(local, remote) {
  const map = new Map(remote.map(t=>[t.hash,t]));
  for (const l of local) {
    const r = map.get(l.hash);
    const final = r && r.status!=='pending';
    map.set(l.hash, r ? {...r,...l, status:final?r.status:l.status, stalled:final?false:l.stalled, note:final?null:l.note} : l);
  }
  const list = [...map.values()].sort((a,b)=>(b.time||0)-(a.time||0));
  const mined = list.filter(t=>t.nonce!=null && (t.status==='success'||t.status==='failed'));
  // Pending dengan nonce yang sudah dipakai transaksi lain berarti telah diganti
  return list.map(t=>t.status==='pending' && t.nonce!=null && mined.some(m=>m.hash!==t.hash && m.nonce===t.nonce && m.from.toLowerCase()===t.from.toLowerCase())
    ? {...t,status:'replaced',stalled:false,note:null} : t);
}
