import React from 'react';
import { ActivityIndicator } from 'react-native';
import { Text } from '../ui';
import { fmtGwei } from '../display';
import { C, T } from '../theme';
import { Button, Card, Row } from '../ui';

export default function NetworkInfo({chain}) {
  const {data, loading, error, refresh} = chain;
  return (
    <Card style={{gap:8,marginVertical:14}}>
      <Row label="Nonce (pending)" value={data?.nonce ?? '-'}/>
      <Row label="Max fee" value={fmtGwei(data?.maxFee)}/>
      <Row label="Priority fee" value={fmtGwei(data?.priorityFee)}/>
      {loading&&<ActivityIndicator color={C.text}/>}
      {error&&<Text style={[T.body,{color:C.fail}]}>{error}{data?' Data above may be stale.':''}</Text>}
      <Button secondary title={error?'Try again':'Refresh'} disabled={loading} onPress={refresh}/>
    </Card>
  );
}
