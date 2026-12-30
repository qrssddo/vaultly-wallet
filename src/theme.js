import { Platform } from 'react-native';

export const C = {
  bg: '#0D1114',
  surface: '#141A1F',
  soft: '#1A2229', // Elevated Card
  line: 'rgba(148,163,184,0.16)',
  dash: 'rgba(148,163,184,0.32)',
  text: '#F1F5F9',
  sub: '#94A3B8',
  accent: '#2ED59B', // Mint Signal
  onAccent: '#0D1114',
  peri: '#2ED59B',
  blush: '#241D12',
  ok: '#2ED59B',
  wait: '#F59E0B',
  fail: '#EF4444',
};

// Nama lama dipertahankan untuk komponen lain. Nilainya kini mint tanpa neon.
export const GRADIENT = ['#34DCA2', '#2ED59B', '#29C58F'];
export const GLASS = { bg: 'rgba(148,163,184,0.08)', line: 'rgba(148,163,184,0.16)' };
export const R = { card: 18, tile: 12, button: 14, pill: 999 };

const SYSTEM_SANS = Platform.select({ android: 'sans-serif', default: 'System' });

// Satu keluarga font: Plus Jakarta Sans (Medium, SemiBold, Bold)
export const F = {
  reg: 'PlusJakartaSans_500Medium',
  med: 'PlusJakartaSans_500Medium',
  semi: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  sans: 'PlusJakartaSans_500Medium',
};

const tab = { fontVariant: ['tabular-nums'] };

export const T = {
  hero: { fontFamily: F.bold, fontSize: 38, lineHeight: 46, letterSpacing: -1, color: C.text, ...tab },
  h1: { fontFamily: F.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.8, color: C.text },
  h2: { fontFamily: F.bold, fontSize: 18, lineHeight: 24, letterSpacing: -0.3, color: C.text },
  body: { fontFamily: F.med, fontSize: 14, lineHeight: 22, color: C.sub },
  data: { fontFamily: F.semi, fontSize: 14, lineHeight: 20, color: C.text, ...tab },
  micro: { fontFamily: F.semi, fontSize: 11, lineHeight: 15, letterSpacing: 0.8, color: C.sub, textTransform: 'uppercase' },
  btn: { fontFamily: F.semi, fontSize: 15, lineHeight: 20, color: C.text },
};

// Fallback bila font kustom gagal dimuat. Aman dipanggil berulang.
let fallbackApplied = false;
export const applySystemFonts = () => {
  if (fallbackApplied) return;
  fallbackApplied = true;
  Object.values(T).forEach(style => {
    if (!style || typeof style !== 'object') return;
    if (style.fontFamily === F.bold) {
      Object.assign(style, { fontFamily: SYSTEM_SANS, fontWeight: '700' });
    } else if (style.fontFamily === F.semi) {
      Object.assign(style, { fontFamily: SYSTEM_SANS, fontWeight: '600' });
    } else {
      Object.assign(style, { fontFamily: SYSTEM_SANS, fontWeight: '500' });
    }
  });
  F.reg = SYSTEM_SANS;
  F.med = SYSTEM_SANS;
  F.semi = SYSTEM_SANS;
  F.bold = SYSTEM_SANS;
  F.sans = SYSTEM_SANS;
};