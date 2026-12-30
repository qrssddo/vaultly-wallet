import React, { useMemo, useRef, useState } from 'react';
import { Animated, Modal, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import Svg, { Polygon, Rect } from 'react-native-svg';
import { Check, ChevronDown, Copy, QrCode, X } from 'lucide-react-native';
import { C, F, R, T } from '../theme';
import { Card, IconButton, Mesh, Tap, Text, s } from '../ui';
import { short } from '../tx/format';

function hashBits(input, size) {
  const bytes = [];
  const text = String(input || '0x0');
  let seed = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    seed ^= text.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  for (let n = 0; n < size * size; n += 1) {
    seed ^= (seed << 13) + n * 7919;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    bytes.push((seed >>> 0) % 2 === 0);
  }
  return bytes;
}

function isFinderCell(r, c, size) {
  const boxes = [
    [0, 0],
    [0, size - 7],
    [size - 7, 0],
  ];
  return boxes.some(([br, bc]) => {
    const dr = r - br;
    const dc = c - bc;
    if (dr < 0 || dr >= 7 || dc < 0 || dc >= 7) return false;
    if (dr === 0 || dr === 6 || dc === 0 || dc === 6) return true;
    return dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
  });
}

function QrMatrix({ value, size = 21 }) {
  const matrix = useMemo(() => hashBits(value, size), [value, size]);
  const rects = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const dark = isFinderCell(r, c, size) || matrix[r * size + c];
      const inCenter = r >= 8 && r <= 12 && c >= 8 && c <= 12;
      if (dark && !inCenter) {
        rects.push(<Rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill={C.onAccent} />);
      }
    }
  }
  return (
    <Svg width={216} height={216} viewBox={`0 0 ${size} ${size}`}>
      <Rect x={0} y={0} width={size} height={size} fill="#FFFFFF" rx={1.5} />
      {rects}
    </Svg>
  );
}

function ChainBadgeLogo({ symbol = 'ETH' }) {
  const sym = String(symbol || 'ETH').toUpperCase();
  if (sym === 'ETH' || sym === 'WETH') {
    return (
      <Svg width={26} height={26} viewBox="0 0 24 24">
        <Polygon points="12,2 5.5,12.1 12,15.8" fill="#C7D2FE" />
        <Polygon points="12,2 18.5,12.1 12,15.8" fill="#FFFFFF" />
        <Polygon points="12,17.2 5.5,13.5 12,22" fill="#93C5FD" />
        <Polygon points="12,17.2 18.5,13.5 12,22" fill={C.accent} />
      </Svg>
    );
  }
  return <Text style={{ fontFamily: F.bold, fontSize: 11, color: C.accent }}>{sym.slice(0, 4)}</Text>;
}

export default function Receive({
  network,
  networks = [],
  address,
  onSelectNetwork,
  onClose,
}) {
  const insets = useSafeAreaInsets();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [toastText, setToastText] = useState('');

  const toastAnim = useRef(new Animated.Value(0)).current;
  const toastTimer = useRef(null);

  const netList = useMemo(() => {
    if (Array.isArray(networks) && networks.length > 0) return networks;
    return network ? [network] : [];
  }, [networks, network]);

  const activeNet = network || netList[0] || { name: 'Sepolia', symbol: 'ETH', id: 11155111 };
  const activeAddr = address || '';
  const chainLabel = activeNet?.name || 'Network';
  const symbol = activeNet?.symbol || 'ETH';
  const isCopied = copiedKey === 'main';

  const showToast = msg => {
    setToastText(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    Animated.timing(toastAnim, {
      toValue: 1,
      duration: 180,
      useNativeDriver: true,
    }).start();
    toastTimer.current = setTimeout(() => {
      Animated.timing(toastAnim, {
        toValue: 0,
        duration: 220,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setToastText('');
      });
    }, 1700);
  };

  const copyAddress = async (key, addr = activeAddr) => {
    if (!addr) return;
    await Clipboard.setStringAsync(addr);
    setCopiedKey(key);
    showToast('Address copied');
    setTimeout(() => {
      setCopiedKey(prev => (prev === key ? '' : prev));
    }, 1800);
  };

  const shareAddress = async () => {
    if (!activeAddr) return;
    try {
      await Share.share({
        message: `${chainLabel} (${symbol}) address: ${activeAddr}`,
      });
    } catch {}
  };

  const toastTranslateY = toastAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-18, 0],
  });

  return (
    <Modal visible animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <Mesh />
      <View
        style={{
          flex: 1,
          backgroundColor: C.bg,
          paddingTop: Math.max(insets.top, 14) + 8,
          paddingBottom: Math.max(insets.bottom, 28) + 22,
          paddingHorizontal: 24,
          justifyContent: 'space-between',
        }}
      >
        {!!toastText && (
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: Math.max(insets.top, 14) + 6,
              left: 0,
              right: 0,
              zIndex: 20,
              alignItems: 'center',
              opacity: toastAnim,
              transform: [{ translateY: toastTranslateY }],
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                paddingHorizontal: 16,
                paddingVertical: 10,
                borderRadius: R.pill,
                backgroundColor: C.card,
                borderWidth: 1,
                borderColor: C.line,
              }}
            >
              <Check size={15} color={C.ok} />
              <Text style={[T.btn, { fontSize: 13 }]}>{toastText}</Text>
            </View>
          </Animated.View>
        )}

        <View style={{ gap: 26 }}>
          <View style={[s.row, { borderBottomWidth: 0, justifyContent: 'space-between', paddingVertical: 0 }]}>
            <Text style={T.h2}>Receive</Text>
            <IconButton icon={X} label="Close" onPress={onClose} />
          </View>

          <View style={{ alignItems: 'center' }}>
            <Tap
              onPress={() => setPickerOpen(true)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                paddingHorizontal: 18,
                paddingVertical: 11,
                borderRadius: R.pill,
                backgroundColor: C.soft,
                borderWidth: 1,
                borderColor: C.line,
              }}
            >
              <Text style={T.btn}>{chainLabel}</Text>
              <ChevronDown size={16} color={C.sub} />
            </Tap>
          </View>

          <View style={{ alignItems: 'center', gap: 22, paddingTop: 6 }}>
            <View
              style={{
                padding: 24,
                borderRadius: 28,
                backgroundColor: '#FFFFFF',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <QrMatrix value={`${activeNet?.id || ''}:${activeAddr}`} />
              <View
                style={{
                  position: 'absolute',
                  width: 50,
                  height: 50,
                  borderRadius: 25,
                  backgroundColor: C.bg,
                  borderWidth: 3,
                  borderColor: '#FFFFFF',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <ChainBadgeLogo symbol={symbol} />
              </View>
            </View>

            <Tap
              onPress={() => copyAddress('main', activeAddr)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                paddingHorizontal: 14,
                paddingVertical: 8,
              }}
            >
              <Text style={T.data}>{activeAddr ? short(activeAddr) : '—'}</Text>
              {isCopied ? <Check size={16} color={C.ok} /> : <Copy size={16} color={C.sub} />}
            </Tap>
          </View>
        </View>

        <View style={{ gap: 16 }}>
          <Text style={[T.body, { textAlign: 'center', color: C.sub, fontSize: 13 }]}>
            {`Use to receive tokens on the ${chainLabel} network only.`}
          </Text>

          <View style={{ flexDirection: 'row', gap: 14 }}>
            <Tap
              onPress={() => copyAddress('main', activeAddr)}
              style={{
                flex: 1,
                minHeight: 64,
                borderRadius: 18,
                backgroundColor: C.soft,
                borderWidth: 1,
                borderColor: isCopied ? C.accent : C.line,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 18,
              }}
            >
              <Text style={[T.btn, { color: isCopied ? C.accent : C.text }]} numberOfLines={1}>
                {isCopied ? 'Copied' : 'Copy address'}
              </Text>
            </Tap>

            <Tap
              onPress={shareAddress}
              style={{
                flex: 1,
                minHeight: 64,
                borderRadius: 18,
                backgroundColor: C.accent,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 18,
              }}
            >
              <Text style={[T.btn, { color: C.onAccent }]} numberOfLines={1}>
                Share
              </Text>
            </Tap>
          </View>
        </View>
      </View>

      <Modal visible={pickerOpen} animationType="slide" statusBarTranslucent onRequestClose={() => setPickerOpen(false)}>
        <Mesh />
        <View
          style={{
            flex: 1,
            backgroundColor: C.bg,
            paddingTop: Math.max(insets.top, 12) + 8,
            paddingBottom: Math.max(insets.bottom, 16),
            paddingHorizontal: 20,
            gap: 12,
          }}
        >
          <View style={[s.row, { borderBottomWidth: 0, justifyContent: 'space-between', paddingVertical: 0 }]}>
            <Text style={T.h2}>Change network</Text>
            <IconButton icon={X} label="Close" onPress={() => setPickerOpen(false)} />
          </View>

          <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
            {netList.map((item, idx) => {
              const selected = item?.id === activeNet?.id;
              return (
                <Card
                  key={item?.id ?? idx}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderColor: selected ? C.accent : C.line,
                    backgroundColor: selected ? C.soft : C.card,
                  }}
                >
                  <Tap
                    onPress={() => {
                      onSelectNetwork?.(item);
                      setPickerOpen(false);
                    }}
                    style={{ flex: 1, gap: 2 }}
                  >
                    <Text style={T.btn}>{item?.name || 'Network'}</Text>
                    <Text style={T.data}>{activeAddr ? short(activeAddr) : '—'}</Text>
                  </Tap>

                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <IconButton
                      icon={QrCode}
                      label="Select network QR"
                      onPress={() => {
                        onSelectNetwork?.(item);
                        setPickerOpen(false);
                      }}
                    />
                    <IconButton
                      icon={copiedKey === `row-${item?.id ?? idx}` ? Check : Copy}
                      label="Copy address"
                      onPress={() => copyAddress(`row-${item?.id ?? idx}`, activeAddr)}
                    />
                  </View>
                </Card>
              );
            })}
          </ScrollView>
        </View>
      </Modal>
    </Modal>
  );
}