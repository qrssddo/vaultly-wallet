import React, { useRef, useState } from 'react';
import { View, Linking } from 'react-native';
import { Text } from '../ui';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { C, T, R } from '../theme';
import { Button } from '../ui';

export default function Scanner({onScan, onCancel}) {
  const [permission,request] = useCameraPermissions();
  const done = useRef(false); // kamera memicu berkali-kali
  const [failed,setFailed] = useState(false);
  return (<View style={{gap:12}}>
    {!permission ? <Text style={T.body}>Checking camera permission...</Text> : !permission.granted ? <>
      <Text style={T.body}>The camera is only used to read address QR codes. No photos are saved.</Text>
      {permission.canAskAgain ? <Button title="Allow camera" onPress={request}/> : <Button title="Open Settings" onPress={Linking.openSettings}/>}
    </> : failed ? <Text style={[T.body,{color:C.fail}]}>Could not open the camera.</Text> :
      <CameraView style={{width:'100%',aspectRatio:1,borderRadius:R.card,overflow:'hidden'}} facing="back"
        barcodeScannerSettings={{barcodeTypes:['qr']}} onMountError={()=>setFailed(true)}
        onBarcodeScanned={({data})=>{ if (!done.current) { done.current=true; onScan(data); } }}/>}
    <Button secondary title="Enter manually" onPress={onCancel}/>
  </View>);
}
