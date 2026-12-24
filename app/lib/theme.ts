export type Theme = 'light' | 'dark' | 'parchment' | 'system';

export interface AccentPreset {
  id: string;
  name: string;
  hex: string;
}

// 5 distinct free button accent colors (no duplicate pinks or oranges)
export const ACCENT_PRESETS: AccentPreset[] = [
  { id: 'pink', name: 'Studio Pink', hex: '#E91E8C' },
  { id: 'terracotta', name: 'Terracotta', hex: '#C84B31' },
  { id: 'crimson', name: 'REC Crimson', hex: '#E11D48' },
  { id: 'cobalt', name: 'Klein Cobalt', hex: '#2563EB' },
  { id: 'plum', name: 'Ultraviolet', hex: '#7C3AED' },
];

export const ACCENT_STORAGE_KEY = 'supertime_accent';
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function normalizeAccentHex(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toUpperCase() : null;
}

export function isFreeAccentPreset(hex: string | null): boolean {
  if (hex === null) return true;
  const normalized = normalizeAccentHex(hex);
  if (!normalized) return false;
  return ACCENT_PRESETS.some((preset) => preset.hex === normalized);
}

export function getContrastForeground(hex: string): '#111111' | '#FFFFFF' {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const luminance = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return luminance > 0.42 ? '#111111' : '#FFFFFF';
}
