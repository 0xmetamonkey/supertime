'use client';
import { useEffect } from 'react';
import { Wallet, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useWallet } from './WalletContext';

type WalletProps = {
  onBalanceChange?: (balance: number) => void;
  onWalletUpdate?: (data: { balance: number; withdrawable: number; isCreator: boolean }) => void;
};

export default function WalletManager({ onBalanceChange, onWalletUpdate }: WalletProps) {
  const router = useRouter();
  const { balance, withdrawable, isCreator, loaded, currency, formatCurrency } = useWallet();

  useEffect(() => {
    if (!loaded) return;
    if (onBalanceChange) onBalanceChange(balance);
    if (onWalletUpdate) onWalletUpdate({ balance, withdrawable, isCreator });
  }, [loaded, balance, withdrawable, isCreator, onBalanceChange, onWalletUpdate]);

  return (
    <button
      type="button"
      onClick={() => router.push('/dashboard?tab=wallet')}
      className="flex items-center gap-2.5 bg-surface hover:bg-background border border-border px-3.5 py-2 rounded-xl shadow-xs transition-all cursor-pointer group"
    >
      <Wallet className="w-4 h-4 text-muted group-hover:text-foreground transition-colors" />
      <span className="text-foreground font-semibold text-sm tabular-nums">
        {!loaded ? '...' : formatCurrency(balance)}
      </span>
      <span className="text-[10px] font-mono uppercase text-muted bg-background border border-border/70 px-1.5 py-0.5 rounded-full">
        {currency}
      </span>
      <div className="w-5 h-5 rounded-full bg-foreground text-background flex items-center justify-center ml-0.5">
        <Plus className="w-3 h-3" />
      </div>
    </button>
  );
}
