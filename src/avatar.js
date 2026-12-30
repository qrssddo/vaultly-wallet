import React from 'react';
import { View } from 'react-native';
import { Text } from './ui';
import { C, T } from './theme';

const EMOJI_MATCH_RE = /(\p{Extended_Pictographic}(\uFE0F|\u200D\p{Extended_Pictographic})*)/gu;

export function extractEmoji(value) {
  if (!value) return '';
  const raw = String(value).trim();
  const stripped = raw.startsWith('emoji:') ? raw.slice(6).trim() : raw;
  const matches = stripped.match(EMOJI_MATCH_RE);
  return matches && matches.length ? matches[matches.length - 1] : '';
}

export function normalizeAvatarInput(value) {
  if (!value) return '';
  const trimmed = String(value).trim();
  if (trimmed.startsWith('preset:')) return '';
  const emoji = extractEmoji(trimmed);
  if (emoji) return emoji;
  return trimmed.replace(/[^a-zA-Z0-9]/g, '').slice(0, 2).toUpperCase();
}

export function initialsFromName(label = '') {
  const clean = String(label).replace(/[^a-zA-Z0-9\s]/g, ' ').trim();
  if (!clean) return 'VL';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function AccountAvatar({ name, avatar, size = 38 }) {
  const normalized = normalizeAvatarInput(avatar);
  const emoji = extractEmoji(normalized);
  const label = normalized || initialsFromName(name);
  const textSize = Math.max(12, Math.round(size * (label.length >= 2 ? 0.34 : 0.42)));

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: C.soft,
        borderWidth: 1,
        borderColor: C.line,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {emoji ? (
        <Text
          raw
          numberOfLines={1}
          style={{
            fontSize: Math.max(16, Math.round(size * 0.48)),
            lineHeight: Math.max(20, Math.round(size * 0.56)),
            textAlign: 'center',
          }}
        >
          {emoji}
        </Text>
      ) : (
        <Text
          raw
          numberOfLines={1}
          style={[
            T.micro,
            {
              color: C.text,
              fontSize: textSize,
              lineHeight: Math.round(textSize * 1.15),
              fontWeight: '700',
              letterSpacing: 0.4,
              textAlign: 'center',
            },
          ]}
        >
          {label}
        </Text>
      )}
    </View>
  );
}