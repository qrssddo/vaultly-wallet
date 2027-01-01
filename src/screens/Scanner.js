import React, { useRef, useState } from 'react';
import { View, Linking } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Text, Button } from '../ui';
import { C, R } from '../theme';

export default function Scanner({ onScan, onCancel }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [failed, setFailed] = useState(false);
  const locked = useRef(false);

  if (!permission) {
    return <Text>Checking camera permission...</Text>;
  }

  if (!permission.granted) {
    return (
      <View style={{ gap: 12 }}>
        <Text>The camera is only used to read address QR codes.</Text>
        {permission.canAskAgain ? (
          <Button title="Allow camera" onPress={requestPermission} />
        ) : (
          <Button title="Open Settings" onPress={Linking.openSettings} />
        )}
        <Button secondary title="Enter manually" onPress={onCancel} />
      </View>
    );
  }

  if (failed) {
    return (
      <View style={{ gap: 12 }}>
        <Text>Could not open camera.</Text>
        <Button
          title="Retry"
          onPress={() => {
            locked.current = false;
            setFailed(false);
          }}
        />
        <Button secondary title="Enter manually" onPress={onCancel} />
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      <View style={{ width: '100%', height: 340, borderRadius: R.card, overflow: 'hidden' }}>
        <CameraView
          style={{ flex: 1 }}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onMountError={() => setFailed(true)}
          onBarcodeScanned={({ data, raw }) => {
            const value = String(data ?? raw ?? '').trim();
            if (!value || locked.current) return;
            locked.current = true;
            onScan?.(value);
          }}
        />
      </View>
      <Button secondary title="Enter manually" onPress={onCancel} />
    </View>
  );
}