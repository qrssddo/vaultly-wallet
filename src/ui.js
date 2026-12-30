import React, { useState } from 'react';
import { View, Text as RNText, TextInput as RNInput, Pressable, StyleSheet } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Copy, Check } from 'lucide-react-native';
import { C, T, F, R } from './theme';
import { tr } from './i18n';
import { Pulse } from './motion';
import { short } from './tx/format';

export const Mesh = () => (
  <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: C.bg }]} />
);

// Dulu gradien. Kini isian datar agar pemakai lama tetap terbaca.
export const Gradient = () => (
  <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: C.soft }]} />
);

export const Text = ({ children, raw, style, ...p }) => {
  const parts = [].concat(children);
  const plain = parts.every(x => typeof x === 'string' || typeof x === 'number');
  return (
    <RNText {...p} style={[{ fontFamily: F.sans, color: C.text }, style]}>
      {raw ? children : plain ? tr(parts.join('')) : children}
    </RNText>
  );
};

export const TextInput = ({ placeholder, style, ...p }) => (
  <RNInput
    placeholderTextColor={C.sub}
    selectionColor={C.accent}
    {...p}
    placeholder={tr(placeholder)}
    style={[{ fontFamily: F.sans, color: C.text }, style]}
  />
);

export const Tap = ({ style, children, label, disabled, ...p }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={tr(label)}
    accessibilityState={{ disabled: !!disabled }}
    disabled={disabled}
    {...p}
    style={({ pressed }) => [style, pressed && s.pressed, disabled && s.disabled]}
  >
    {children}
  </Pressable>
);

export const Button = ({ title, secondary, accent, danger, style, ...p }) => (
  <Tap
    {...p}
    style={[
      s.btn,
      danger ? s.danger : secondary ? s.ghost : s.primary,
      style,
    ]}
  >
    <Text style={[T.btn, danger ? { color: C.fail } : !secondary && { color: C.onAccent }]}>
      {title}
    </Text>
  </Tap>
);

export const Card = ({ style, children }) => (
  <View style={[s.card, style]}>{children}</View>
);

export const Badge = ({ children, white }) => (
  <View style={[s.badge, white && { backgroundColor: C.surface }]}>
    <Text style={[T.micro, { color: C.text }]}>{children}</Text>
  </View>
);

export const Hero = ({ children }) => <View style={s.hero}>{children}</View>;

export const Row = ({ label, value, color }) => (
  <View style={s.row}>
    <Text style={T.body}>{label}</Text>
    <Text selectable style={[T.data, { flex: 1, textAlign: 'right' }, color && { color }]}>
      {value}
    </Text>
  </View>
);

const STATUS = {
  pending: ['Pending', C.wait],
  success: ['Success', C.ok],
  failed: ['Failed', C.fail],
  replaced: ['Replaced tx', C.sub],
};

export const Status = ({ value }) => {
  const [label, color] = STATUS[value] || [String(value || 'Unknown'), C.sub];
  return (
    <Pulse active={value === 'pending'}>
      <Text style={[T.micro, { color }]}>{label}</Text>
    </Pulse>
  );
};

export const IconButton = ({ icon: Icon, label, onPress, disabled }) => (
  <Tap label={label} onPress={onPress} disabled={disabled} style={s.icon}>
    <Icon size={20} color={C.text} strokeWidth={1.75} />
  </Tap>
);

export function AddressPill({ address }) {
  const [done, setDone] = useState(false);
  const Icon = done ? Check : Copy;
  return (
    <Tap
      label="Copy address"
      style={s.pill}
      onPress={async () => {
        await Clipboard.setStringAsync(address);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      <Text style={T.data}>{done ? 'Copied' : short(address)}</Text>
      <Icon size={15} color={done ? C.accent : C.sub} />
    </Tap>
  );
}

export const s = StyleSheet.create({
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.85 },
  disabled: { opacity: 0.4 },
  btn: {
    minHeight: 52,
    borderRadius: R.button,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  primary: { backgroundColor: C.accent, borderColor: C.accent },
  ghost: { backgroundColor: C.surface, borderColor: C.line },
  danger: { backgroundColor: C.surface, borderColor: C.fail },
  card: {
    backgroundColor: C.surface,
    borderRadius: R.card,
    borderWidth: 1,
    borderColor: C.line,
    padding: 16,
  },
  hero: {
    backgroundColor: C.soft,
    borderRadius: R.card,
    borderWidth: 1,
    borderColor: C.line,
    padding: 18,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: C.soft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: R.pill,
    borderWidth: 1,
    borderColor: C.line,
  },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: 1,
    borderColor: C.line,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: R.tile,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    minHeight: 44,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: R.pill,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.surface,
  },
});

export const Toggle = ({ value, onChange, label }) => (
  <Tap
    accessibilityRole="switch"
    accessibilityState={{ checked: value }}
    label={label}
    onPress={() => onChange(!value)}
    style={{ width: 56, height: 48, justifyContent: 'center' }}
  >
    <View
      style={{
        width: 48,
        height: 28,
        borderRadius: 14,
        padding: 3,
        borderWidth: 1,
        borderColor: C.line,
        backgroundColor: value ? C.accent : C.soft,
      }}
    >
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: 10,
          backgroundColor: value ? C.onAccent : C.text,
          alignSelf: value ? 'flex-end' : 'flex-start',
        }}
      />
    </View>
  </Tap>
);