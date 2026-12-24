'use client';

import React, { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from 'react';
import {
  ACCENT_PRESETS,
  ACCENT_STORAGE_KEY,
  getContrastForeground,
  normalizeAccentHex,
  type AccentPreset,
  type Theme,
} from '@/app/lib/theme';

export { ACCENT_PRESETS, getContrastForeground, normalizeAccentHex, type AccentPreset, type Theme };

const listeners = new Set<() => void>();
let isHydrated = false;
let storedTheme: Theme = 'system';
let storedAccent: string | null = null;

function emitStoreChange() {
  listeners.forEach((listener) => listener());
}

function readThemeFromStorage(): Theme {
  if (typeof window === 'undefined') return 'system';
  const saved = window.localStorage.getItem('theme');
  if (saved === 'light' || saved === 'dark' || saved === 'parchment' || saved === 'system') {
    return saved;
  }
  return 'system';
}

function readAccentFromStorage(): string | null {
  if (typeof window === 'undefined') return null;
  return normalizeAccentHex(window.localStorage.getItem(ACCENT_STORAGE_KEY));
}

function hydrateFromStorage() {
  storedTheme = readThemeFromStorage();
  storedAccent = readAccentFromStorage();
  isHydrated = true;
  applyThemeToDom(storedTheme);
  emitStoreChange();
}

function subscribeThemeStore(listener: () => void) {
  listeners.add(listener);
  const handleStorage = () => {
    storedTheme = readThemeFromStorage();
    storedAccent = readAccentFromStorage();
    applyThemeToDom(storedTheme);
    emitStoreChange();
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorage);
    }
  };
}

function getThemeSnapshot(): Theme {
  return isHydrated ? storedTheme : 'system';
}

function getAccentSnapshot(): string | null {
  return isHydrated ? storedAccent : null;
}

function applyThemeToDom(currentTheme: Theme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('dark', 'light', 'parchment');

  if (currentTheme === 'parchment') {
    root.classList.add('parchment');
    return;
  }

  const isDark =
    currentTheme === 'dark' ||
    (currentTheme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);

  root.classList.add(isDark ? 'dark' : 'light');
}

interface ThemeProviderProps {
  children: React.ReactNode;
}

const ThemeContext = createContext<{
  theme: Theme;
  setTheme: (theme: Theme) => void;
  accentColor: string | null;
  setAccentColor: (hex: string | null) => void;
}>({
  theme: 'system',
  setTheme: () => null,
  accentColor: null,
  setAccentColor: () => null,
});

export function ThemeProvider({ children }: ThemeProviderProps) {
  const theme = useSyncExternalStore<Theme>(
    subscribeThemeStore,
    getThemeSnapshot,
    () => 'system'
  );
  const accentColor = useSyncExternalStore<string | null>(
    subscribeThemeStore,
    getAccentSnapshot,
    () => null
  );

  const setTheme = useCallback((newTheme: Theme) => {
    storedTheme = newTheme;
    isHydrated = true;
    window.localStorage.setItem('theme', newTheme);
    applyThemeToDom(newTheme);
    emitStoreChange();
  }, []);

  const setAccentColor = useCallback((hex: string | null) => {
    const normalized = normalizeAccentHex(hex);
    storedAccent = normalized;
    isHydrated = true;
    if (normalized) {
      window.localStorage.setItem(ACCENT_STORAGE_KEY, normalized);
    } else {
      window.localStorage.removeItem(ACCENT_STORAGE_KEY);
    }
    emitStoreChange();
  }, []);

  useEffect(() => {
    hydrateFromStorage();

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      if (storedTheme === 'system') {
        applyThemeToDom('system');
      }
    };
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, accentColor, setAccentColor }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
