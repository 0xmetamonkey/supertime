'use client';

import React from 'react';
import { CurrencyCode, SUPPORTED_CURRENCIES } from '@/app/lib/networth';
import { useWallet } from './WalletContext';

interface CurrencySelectorProps {
  value?: CurrencyCode;
  onChange?: (code: CurrencyCode) => void;
  compact?: boolean;
  className?: string;
}

export default function CurrencySelector({
  value,
  onChange,
  compact = false,
  className = '',
}: CurrencySelectorProps) {
  const { currency, setCurrency } = useWallet();
  const active = value ?? currency;
  const handleSelect = onChange ?? setCurrency;

  return (
    <div
      className={`flex items-center gap-1.5 overflow-x-auto no-scrollbar ${className}`}
      role="group"
      aria-label="Select display currency"
    >
      {(Object.keys(SUPPORTED_CURRENCIES) as CurrencyCode[]).map((code) => {
        const meta = SUPPORTED_CURRENCIES[code];
        const isSelected = active === code;
        return (
          <button
            key={code}
            type="button"
            onClick={() => handleSelect(code)}
            className={`shrink-0 rounded-full font-semibold transition-all cursor-pointer flex items-center gap-1 ${
              compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs'
            } ${
              isSelected
                ? 'bg-foreground text-background shadow-2xs'
                : 'bg-background text-muted border border-border/80 hover:text-foreground hover:border-foreground/30'
            }`}
            title={`${meta.name} (${code})`}
          >
            <span className="opacity-75">{meta.symbol}</span>
            <span>{code}</span>
          </button>
        );
      })}
    </div>
  );
}
