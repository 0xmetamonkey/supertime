'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useUser } from '@clerk/nextjs';
import {
  CurrencyCode,
  CurrencyConfig,
  SUPPORTED_CURRENCIES,
  formatInrInCurrency,
} from '@/app/lib/networth';

const CURRENCY_STORAGE_KEY = 'supertime_currency';
const WALLET_CACHE_KEY = 'supertime_wallet_cache_v1';

export interface WalletContextValue {
  balance: number;
  withdrawable: number;
  isCreator: boolean;
  plan: string | null;
  isPro: boolean;
  loaded: boolean;
  loading: boolean;
  currency: CurrencyCode;
  currencyConfig: CurrencyConfig;
  setCurrency: (code: CurrencyCode) => void;
  convertFromInr: (amountInr: number) => number;
  formatCurrency: (amountInr: number) => string;
  refreshWallet: () => Promise<void>;
  setLocalBalance: (nextBalance: number) => void;
}

const DEFAULT_CURRENCY: CurrencyCode = 'INR';

const defaultContextValue: WalletContextValue = {
  balance: 0,
  withdrawable: 0,
  isCreator: false,
  plan: null,
  isPro: false,
  loaded: false,
  loading: false,
  currency: DEFAULT_CURRENCY,
  currencyConfig: SUPPORTED_CURRENCIES[DEFAULT_CURRENCY],
  setCurrency: () => {},
  convertFromInr: (amountInr) => amountInr,
  formatCurrency: (amountInr) => formatInrInCurrency(amountInr, DEFAULT_CURRENCY),
  refreshWallet: async () => {},
  setLocalBalance: () => {},
};

const WalletContext = createContext<WalletContextValue>(defaultContextValue);

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const { isSignedIn, isLoaded: authLoaded } = useUser();

  const [balance, setBalance] = useState(0);
  const [withdrawable, setWithdrawable] = useState(0);
  const [isCreator, setIsCreator] = useState(false);
  const [plan, setPlan] = useState<string | null>(null);
  const [isPro, setIsPro] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [currency, setCurrencyState] = useState<CurrencyCode>(DEFAULT_CURRENCY);

  // Hydrate persisted currency preference
  useEffect(() => {
    try {
      const saved = localStorage.getItem(CURRENCY_STORAGE_KEY) as CurrencyCode | null;
      if (saved && saved in SUPPORTED_CURRENCIES) {
        setCurrencyState(saved);
      }
    } catch {}

    const onStorage = (e: StorageEvent) => {
      if (e.key === CURRENCY_STORAGE_KEY && e.newValue && e.newValue in SUPPORTED_CURRENCIES) {
        setCurrencyState(e.newValue as CurrencyCode);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setCurrency = useCallback((code: CurrencyCode) => {
    if (!(code in SUPPORTED_CURRENCIES)) return;
    setCurrencyState(code);
    try {
      localStorage.setItem(CURRENCY_STORAGE_KEY, code);
    } catch {}
  }, []);

  const refreshWallet = useCallback(async () => {
    if (!isSignedIn) return;
    setLoading(true);
    try {
      const res = await fetch('/api/wallet', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (typeof data.balance === 'number') setBalance(data.balance);
      if (typeof data.withdrawable === 'number') setWithdrawable(data.withdrawable);
      if (typeof data.isCreator === 'boolean') setIsCreator(data.isCreator);
      setPlan(data.plan ?? null);
      setIsPro(Boolean(data.isPro));
      setLoaded(true);
      try {
        localStorage.setItem(
          WALLET_CACHE_KEY,
          JSON.stringify({
            balance: typeof data.balance === 'number' ? data.balance : 0,
            withdrawable: typeof data.withdrawable === 'number' ? data.withdrawable : 0,
            isCreator: Boolean(data.isCreator),
            plan: data.plan ?? null,
            isPro: Boolean(data.isPro),
          })
        );
      } catch {}
    } catch (e) {
      console.error('[WalletProvider] Failed to fetch wallet:', e);
    } finally {
      setLoading(false);
    }
  }, [isSignedIn]);

  useEffect(() => {
    if (!authLoaded) return;
    if (!isSignedIn) {
      setBalance(0);
      setWithdrawable(0);
      setIsCreator(false);
      setPlan(null);
      setIsPro(false);
      setLoaded(false);
      try {
        localStorage.removeItem(WALLET_CACHE_KEY);
      } catch {}
      return;
    }

    // Hydrate cached wallet snapshot immediately so the header/UI feels instant
    try {
      const raw = localStorage.getItem(WALLET_CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw) as {
          balance?: number;
          withdrawable?: number;
          isCreator?: boolean;
          plan?: string | null;
          isPro?: boolean;
        };
        if (typeof cached.balance === 'number') setBalance(cached.balance);
        if (typeof cached.withdrawable === 'number') setWithdrawable(cached.withdrawable);
        if (typeof cached.isCreator === 'boolean') setIsCreator(cached.isCreator);
        if (cached.plan !== undefined) setPlan(cached.plan);
        if (typeof cached.isPro === 'boolean') setIsPro(cached.isPro);
        setLoaded(true);
      }
    } catch {}

    refreshWallet();

    const handleRefreshEvent = () => {
      void refreshWallet();
    };
    const handleVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        void refreshWallet();
      }
    };

    window.addEventListener('supertime:wallet-updated', handleRefreshEvent);
    window.addEventListener('supertime:plan-upgraded', handleRefreshEvent);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('supertime:wallet-updated', handleRefreshEvent);
      window.removeEventListener('supertime:plan-upgraded', handleRefreshEvent);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [authLoaded, isSignedIn, refreshWallet]);

  const setLocalBalance = useCallback((nextBalance: number) => {
    setBalance(nextBalance);
  }, []);

  const currencyConfig = SUPPORTED_CURRENCIES[currency] || SUPPORTED_CURRENCIES[DEFAULT_CURRENCY];

  const convertFromInr = useCallback(
    (amountInr: number) => amountInr / currencyConfig.rateAgainstInr,
    [currencyConfig.rateAgainstInr]
  );

  const formatCurrency = useCallback(
    (amountInr: number) => formatInrInCurrency(amountInr, currency),
    [currency]
  );

  return (
    <WalletContext.Provider
      value={{
        balance,
        withdrawable,
        isCreator,
        plan,
        isPro,
        loaded,
        loading,
        currency,
        currencyConfig,
        setCurrency,
        convertFromInr,
        formatCurrency,
        refreshWallet,
        setLocalBalance,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet(): WalletContextValue {
  return useContext(WalletContext);
}
