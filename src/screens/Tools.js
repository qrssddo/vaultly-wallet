import React, { useState } from 'react';
import { View, Linking, Share } from 'react-native';
import { Text, TextInput } from '../ui';
import { ChevronLeft } from 'lucide-react-native';
import { C, T, R } from '../theme';
import { Button, Card, Row, AddressPill, IconButton } from '../ui';
import { PRIMARY } from '../rpc/networks';
import { createRpc } from '../rpc/client';

const FAUCETS = { 11155111:'https://cloud.google.com/application/web3/faucet/ethereum/sepolia', 84532:'https://docs.base.org/get-started/get-funds' };
const input = [T.data,{minHeight:50,borderWidth:1,borderColor:C.line,borderRadius:R.tile,paddingHorizontal:12,backgroundColor:C.soft}];
const Field = p => <TextInput style={input} placeholderTextColor={C.sub} autoCapitalize="none" autoCorrect={false} {...p}/>;

export default function Tools({network, address, custom, setCustom, txs, onBack}) {
  const [url,setUrl] = useState('');
  const [msg,setMsg] = useState('');
  const [info,setInfo] = useState(null);
  const [busy,setBusy] = useState(false);
  const run = async fn => { setBusy(true); setMsg(''); try { await fn(); } catch (e) { setMsg(e.message); } setBusy(false); };
  const ping = async target => {
    const start = Date.now();
    await createRpc(network,target).use(c=>c.getChainId()); // gagal bila chainId tidak cocok
    return Date.now()-start;
  };
  const inspect = () => run(async()=>{
    const ms = await ping(network.rpcUrl);
    const [latest,pending] = await createRpc(network).use(c=>Promise.all(['latest','pending'].map(blockTag=>c.getTransactionCount({address,blockTag}))));
    setInfo({chainId:network.id,ms,latest,pending});
  });
  const saveUrl = () => run(async()=>{
    const value = url.trim();
    if (!value.startsWith('https://')) throw new Error('Custom RPC must use https.');
    const ms = await ping(value);
    await setCustom(network.id,value); setUrl(''); setMsg(`Saved. Latency ${ms} ms.`);
  });
  const current = info?.chainId===network.id ? info : null;
  const diagnostics = () => Share.share({message:JSON.stringify({time:new Date().toISOString(), network:network.name, chainId:network.id,
    rpc:custom[network.id]?'custom':'default', latencyMs:current?.ms, nonceLatest:current?.latest, noncePending:current?.pending, address,
    tx:txs.map(({hash,status,nonce})=>({hash,status,nonce}))},null,2)}).catch(()=>{});
  return (<View style={{gap:12}}>
    <IconButton icon={ChevronLeft} label="Back" onPress={onBack}/>
    <Text style={T.h1}>Testnet tools</Text><Text style={T.micro}>{network.name} · {network.id}</Text>
    {!!msg&&<Text style={[T.body,{color:C.wait}]}>{msg}</Text>}
    <Card style={{gap:10}}><Text style={T.h2}>Faucet</Text><AddressPill address={address}/>
      {FAUCETS[network.id]&&<Button secondary title="Open faucet" onPress={()=>Linking.openURL(FAUCETS[network.id])}/>}
      {network.chain.blockExplorers&&<Button secondary title="Address on Explorer" onPress={()=>Linking.openURL(`${network.chain.blockExplorers.default.url}/address/${address}`)}/>}
    </Card>
    <Card style={{gap:10}}><Text style={T.h2}>Custom RPC</Text>
      {PRIMARY.includes(network.id) ? <>
        <Field value={url} onChangeText={setUrl} placeholder="https://..."/>
        <Button title="Test and save" disabled={busy||!url} onPress={saveUrl}/>
        {!!custom[network.id]&&<Button secondary title="Reset to default" onPress={()=>run(()=>setCustom(network.id,null))}/>}
      </> : <Text style={T.body}>Manage this network under Settings, Networks.</Text>}
    </Card>
    <Card style={{gap:8}}><Text style={T.h2}>Nonce and latency</Text>
      <Row label="Latest" value={current?.latest??'-'}/><Row label="Pending" value={current?.pending??'-'}/>
      <Row label="Latency" value={current?`${current.ms} ms`:'-'}/>
      <Button secondary title="Check" disabled={busy} onPress={inspect}/>
      <Button secondary title="Share diagnostics" onPress={diagnostics}/>
      <Text style={T.body}>No seed, keys, vault, or RPC URL. Includes your public address and hashes.</Text>
    </Card>
  </View>);
}
