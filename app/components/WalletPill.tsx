'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { Wallet, ArrowRight, Plus, TrendingUp, Globe, Loader2, Coins } from 'lucide-react';
import { useUser, useClerk } from '@clerk/nextjs';
import { useWallet } from './WalletContext';
import CurrencySelector from './CurrencySelector';
import { startWalletTopUp } from '@/app/lib/walletCheckout';
import { formatCreditUnitValue } from '@/app/lib/networth';
import { useAlertDialog } from './AlertDialog';

interface WalletPillProps {
  /** Show a compact currency pill even when the visitor is signed out */
  showForGuests?: boolean;
  className?: string;
}

const TOP_UP_PACKS = [100, 500, 1000, 5000];

export default function WalletPill({ showForGuests = true, className = '' }: WalletPillProps) {
  const { isSignedIn, user } = useUser();
  const { openSignIn } = useClerk();
  const {
    balance,
    withdrawable,
    isCreator,
    loaded,
    currency,
    currencyConfig,
    formatCurrency,
    refreshWallet,
  } = useWallet();
  const { alert: customAlert, AlertDialog } = useAlertDialog();

  const [isOpen, setIsOpen] = useState(false);
  const [isToppingUp, setIsToppingUp] = useState<number | null>(null);
  const [showRechargePacks, setShowRechargePacks] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setShowRechargePacks(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [isOpen]);

  if (!isSignedIn && !showForGuests) return null;

  const handleQuickTopUp = async (amountInr: number) => {
    if (!isSignedIn) {
      setIsOpen(false);
      openSignIn();
      return;
    }

    setIsToppingUp(amountInr);
    const result = await startWalletTopUp({
      amountInr,
      prefill: {
        email: user?.primaryEmailAddress?.emailAddress,
        name: user?.fullName || undefined,
      },
    });
    setIsToppingUp(null);

    if (result.status === 'paid') {
      await refreshWallet();
      setIsOpen(false);
      await customAlert({
        title: 'Credits Added',
        message: `${result.newCreditsAdded.toLocaleString()} credits (${formatCurrency(result.amountInr)}) added to your wallet.`,
        variant: 'success',
      });
    } else if (result.status === 'failed') {
      await customAlert({
        title: 'Top-up failed',
        message: result.error,
        variant: 'error',
      });
    }
  };

  return (
    <>
      <div className={`relative ${className}`} ref={panelRef}>
        <button
          type="button"
          onClick={() => {
            const next = !isOpen;
            if (!next) setShowRechargePacks(false);
            setIsOpen(next);
          }}
          className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full border transition-all cursor-pointer shadow-2xs group text-xs font-semibold tabular-nums ${
            isOpen
              ? 'border-foreground text-foreground bg-surface'
              : 'border-border/80 bg-surface/80 hover:bg-surface text-foreground hover:border-foreground/30'
          }`}
          title={isSignedIn ? (isCreator ? 'Wallet & Currency' : 'Credits & Recharge') : 'Display Currency'}
          aria-label={isSignedIn ? (isCreator ? 'Open wallet and currency switcher' : 'Open credits and recharge') : 'Select display currency'}
        >
          {isSignedIn ? (
            loaded && !isCreator ? (
              <>
                <Coins className="w-3.5 h-3.5 text-muted group-hover:text-foreground transition-colors shrink-0" strokeWidth={1.75} />
                <span className="truncate max-w-[120px] sm:max-w-[160px]">
                  {balance.toLocaleString()} credits
                </span>
              </>
            ) : (
              <>
                <Wallet className="w-3.5 h-3.5 text-muted group-hover:text-foreground transition-colors shrink-0" strokeWidth={1.75} />
                <span className="truncate max-w-[135px] sm:max-w-[200px]">
                  {loaded ? `${balance.toLocaleString()} cr · ${formatCurrency(balance)}` : '···'}
                </span>
                {loaded && isCreator && (
                  <span className="hidden sm:inline-block text-[9px] font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-background border border-border/80 text-muted">
                    {currency}
                  </span>
                )}
              </>
            )
          ) : (
            <>
              <Globe className="w-3.5 h-3.5 text-muted group-hover:text-foreground transition-colors shrink-0" strokeWidth={1.75} />
              <span>{currencyConfig.symbol}</span>
              <span className="text-[10px] font-mono uppercase">{currency}</span>
            </>
          )}
        </button>

        {isOpen && (
          <div className="absolute right-0 mt-2 w-[90vw] sm:w-80 rounded-2xl bg-surface/95 backdrop-blur-2xl border border-border shadow-2xl p-4 z-50 animate-in fade-in slide-in-from-top-2 duration-150 space-y-4 text-left">
            {isSignedIn ? (
              !loaded ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-muted">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Loading wallet...</span>
                </div>
              ) : isCreator ? (
                <>
                  <div className="flex items-center justify-between border-b border-border/50 pb-2.5">
                    <div className="flex items-center gap-2">
                      <Wallet className="w-4 h-4 text-foreground" />
                      <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                        Wallet
                      </span>
                    </div>
                    <Link
                      href="/dashboard?tab=wallet"
                      onClick={() => setIsOpen(false)}
                      className="text-[11px] font-semibold text-muted hover:text-foreground transition-colors flex items-center gap-1"
                    >
                      <span>Full Wallet</span>
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                  </div>

                  {/* Credit Balance, Money Balance & Earnings (Artists only) */}
                  <div className="rounded-xl bg-background/80 border border-border/70 p-3.5 space-y-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                          Credit Balance
                        </div>
                        <div className="text-2xl font-bold tracking-tight text-foreground tabular-nums mt-0.5">
                          {loaded ? `${balance.toLocaleString()} credits` : 'Loading...'}
                        </div>
                      </div>
                    </div>

                    {loaded && (
                      <div className="pt-2 border-t border-border/50 flex items-center justify-between text-xs">
                        <span className="text-muted">Money Balance</span>
                        <span className="font-bold text-foreground tabular-nums">
                          {formatCurrency(balance)}
                          <span className="text-[10px] font-normal text-muted ml-1.5">
                            (1 cr {currency === 'INR' ? '=' : '≈'} {formatCreditUnitValue(currency)})
                          </span>
                        </span>
                      </div>
                    )}

                    <div className="pt-2 border-t border-border/50 flex items-center justify-between text-xs">
                      <span className="text-muted flex items-center gap-1">
                        <TrendingUp className="w-3 h-3 text-emerald-500" />
                        Withdrawable Earnings
                      </span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {formatCurrency(withdrawable)}
                      </span>
                    </div>
                  </div>

                  {/* Display Currency Switcher */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                        Display Currency
                      </span>
                      <span className="text-[10px] text-muted">{currencyConfig.name}</span>
                    </div>
                    <CurrencySelector compact className="pb-0.5" />
                  </div>

                  {/* Quick Top-up */}
                  <div className="space-y-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted flex items-center gap-1">
                      <Plus className="w-3 h-3" /> Quick Add Funds
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {TOP_UP_PACKS.map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          disabled={isToppingUp !== null}
                          onClick={() => handleQuickTopUp(amt)}
                          className="flex flex-col items-start p-2 rounded-xl border border-border/70 bg-background/60 hover:bg-background hover:border-foreground/30 transition-all cursor-pointer disabled:opacity-50"
                        >
                          <span className="text-xs font-bold text-foreground tabular-nums flex items-center gap-1">
                            {isToppingUp === amt ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <>+{amt.toLocaleString()} cr</>
                            )}
                          </span>
                          <span className="text-[10px] text-muted tabular-nums">
                            {formatCurrency(amt)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2 border-b border-border/50 pb-2.5">
                    <Coins className="w-4 h-4 text-foreground" />
                    <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                      Credits
                    </span>
                  </div>

                  {/* Believer View: Credits Only */}
                  <div className="rounded-xl bg-background/80 border border-border/70 p-3.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                      Credit Balance
                    </div>
                    <div className="text-2xl font-bold tracking-tight text-foreground tabular-nums mt-0.5">
                      {loaded ? `${balance.toLocaleString()} credits` : 'Loading...'}
                    </div>
                  </div>

                  {/* Believer View: Recharge Button & Credit Packs */}
                  {!showRechargePacks ? (
                    <button
                      type="button"
                      onClick={() => setShowRechargePacks(true)}
                      className="w-full py-2.5 px-4 rounded-xl bg-foreground text-background text-xs font-bold flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Recharge Credits</span>
                    </button>
                  ) : (
                    <div className="space-y-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                        Choose Credits to Recharge
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {TOP_UP_PACKS.map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            disabled={isToppingUp !== null}
                            onClick={() => handleQuickTopUp(amt)}
                            className="flex items-center justify-center gap-1 py-2.5 px-3 rounded-xl border border-border/70 bg-background/60 hover:bg-background hover:border-foreground/30 text-xs font-bold text-foreground tabular-nums transition-all cursor-pointer disabled:opacity-50"
                          >
                            {isToppingUp === amt ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <>+{amt.toLocaleString()} credits</>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )
            ) : (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-foreground">Display Currency</span>
                    <span className="text-[10px] text-muted">{currencyConfig.name}</span>
                  </div>
                  <CurrencySelector compact />
                </div>
                <div className="pt-2 border-t border-border/50 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-muted">Sign in to use your wallet</span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      openSignIn();
                    }}
                    className="px-3 py-1.5 rounded-full bg-foreground text-background text-xs font-semibold hover:opacity-90 cursor-pointer"
                  >
                    Sign in
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
      {AlertDialog}
    </>
  );
}
