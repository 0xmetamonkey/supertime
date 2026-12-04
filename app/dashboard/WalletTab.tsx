/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars, react-hooks/exhaustive-deps */
'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { X, CreditCard, Wallet, TrendingUp, Coins, Sparkles } from 'lucide-react';
import { useAlertDialog } from '../components/AlertDialog';
import STWalletManager from '../components/protocol/STWalletManager';
import NetWorthModal from '../components/NetWorthModal';
import CurrencySelector from '../components/CurrencySelector';
import { useWallet } from '../components/WalletContext';
import { startWalletTopUp } from '../lib/walletCheckout';
import { useUser } from '@clerk/nextjs';

interface WalletTabProps {
  withdrawable: number;
  balance: number;
  username?: string;
}

export default function WalletTab({ withdrawable: propWithdrawable, balance: propBalance, username = '' }: WalletTabProps) {
  const router = useRouter();
  const { user } = useUser();
  const { alert: customAlert, AlertDialog } = useAlertDialog();
  const {
    balance: ctxBalance,
    withdrawable: ctxWithdrawable,
    loaded: walletLoaded,
    currency,
    currencyConfig,
    formatCurrency,
    refreshWallet,
  } = useWallet();
  const balance = walletLoaded ? ctxBalance : propBalance;
  const withdrawable = walletLoaded ? ctxWithdrawable : propWithdrawable;
  
  const [isProcessing, setIsProcessing] = useState(false);
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [showTopUpModal, setShowTopUpModal] = useState(false);
  const [showNetWorthModal, setShowNetWorthModal] = useState(false);
  const [upiId, setUpiId] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState<number>(0);

  const handleRecharge = async (amount: number) => {
    setIsProcessing(true);
    const result = await startWalletTopUp({
      amountInr: amount,
      prefill: {
        email: user?.primaryEmailAddress?.emailAddress,
        name: user?.fullName || undefined,
      },
    });
    setIsProcessing(false);

    if (result.status === 'paid') {
      await refreshWallet();
      setShowTopUpModal(false);
      await customAlert({
        title: 'Top Up Success',
        message: `Energy Loaded! ${result.newCreditsAdded.toLocaleString()} credits (${formatCurrency(result.amountInr)}) ready.`,
        variant: 'success',
      });
    } else if (result.status === 'failed') {
      await customAlert({
        title: 'Recharge Error',
        message: result.error,
        variant: 'error',
      });
    }
  };

  const handleWithdrawRequest = async () => {
    if (!upiId || withdrawAmount <= 0) {
      customAlert({
        title: 'Invalid Details',
        message: 'Please check your UPI ID and withdraw amount.',
        variant: 'warning',
      });
      return;
    }
    setIsProcessing(true);
    try {
      const res = await fetch('/api/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'withdraw', amount: withdrawAmount, upiId })
      });
      const data = await res.json();
      if (data.success) {
        customAlert({
          title: 'Settlement Requested',
          message: 'Settlement Request Sent. Funds deducted.',
          variant: 'success',
        }).then(() => {
          window.location.reload();
        });
      } else {
        customAlert({
          title: 'Withdrawal Failed',
          message: data.error || "Withdrawal failed.",
          variant: 'error',
        });
      }
    } catch (e) {
      customAlert({
        title: 'Network Error',
        message: 'Network error. Please try again.',
        variant: 'error',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-8 relative">
      {/* DISPLAY CURRENCY BAR */}
      <div className="bg-surface border border-border rounded-2xl p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-muted block">Display Currency</span>
          <span className="text-xs text-muted">
            Showing wallet &amp; earnings in <strong className="text-foreground">{currencyConfig.name} ({currency})</strong>
          </span>
        </div>
        <CurrencySelector />
      </div>

      {/* CREATIVE NET WORTH VALUATION CARD */}
      <div className="bg-gradient-to-br from-amber-500/10 via-amber-500/[0.04] to-transparent border border-amber-500/25 rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden">
        <div className="relative z-10">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Supertime Time-Ledger Wealth Engine
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 font-semibold border border-amber-500/20">
              Multi-Currency
            </span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-gray-900 dark:text-foreground">
            Creative Net Worth & Artwork Valuation
          </h2>
          <p className="text-sm text-gray-600 dark:text-muted mt-1 max-w-xl">
            Your wealth is mathematically linked to the present market value of your artworks, master session artifacts, and collective faith level across 9 global and crypto currencies.
          </p>
        </div>

        <button
          onClick={() => setShowNetWorthModal(true)}
          className="bg-amber-500 hover:bg-amber-600 active:scale-95 text-white font-bold py-3.5 px-6 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 text-sm shrink-0 cursor-pointer"
        >
          <Coins className="w-4.5 h-4.5" />
          <span>Inspect Net Worth</span>
        </button>
      </div>

      <div className="grid md:grid-cols-2 gap-8">
        
        {/* WITHDRAWABLE / EARNINGS */}
        <div className="bg-white dark:bg-surface border border-gray-100 dark:border-border rounded-2xl p-8 shadow-sm transition-colors flex flex-col justify-between">
          <div>
            <span className="text-sm font-medium text-gray-500">Settled Earnings</span>
            <h2 className="text-4xl font-medium tracking-tight text-gray-900 dark:text-foreground mt-2 mb-1 tabular-nums">{formatCurrency(withdrawable)}</h2>
            {currency !== 'INR' && (
              <p className="text-xs text-gray-500 dark:text-muted mb-3 tabular-nums">₹{withdrawable.toLocaleString()} INR base</p>
            )}
            <p className="text-sm text-gray-500 dark:text-muted mb-8 mt-2">
              Available to withdraw to your linked bank account.
            </p>
          </div>
          <button 
            disabled={withdrawable <= 0}
            className="w-full bg-gray-900 dark:bg-foreground text-white dark:text-background rounded-xl font-medium py-3.5 transition-all hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2" 
            onClick={() => {
              setWithdrawAmount(withdrawable);
              setShowWithdrawModal(true);
            }}
          >
            <Wallet className="w-5 h-5" />
            Withdraw Funds
          </button>
        </div>

        {/* CREDITS / BALANCE */}
        <div className="bg-gray-100 dark:bg-surface border border-gray-200 dark:border-border rounded-2xl p-8 shadow-sm transition-colors text-gray-900 dark:text-foreground flex flex-col justify-between relative overflow-hidden group">
          <div className="absolute -right-12 -top-12 w-48 h-48 bg-neo-pink/10 rounded-full blur-3xl group-hover:bg-neo-pink/20 transition-all pointer-events-none" />
          <div className="relative z-10">
            <span className="text-sm font-medium text-gray-500">Spending Balance</span>
            <h2 className="text-4xl font-medium tracking-tight text-gray-900 dark:text-foreground mt-2 mb-1 tabular-nums">{formatCurrency(balance)}</h2>
            <p className="text-xs text-gray-500 dark:text-muted mb-3 tabular-nums">
              {balance.toLocaleString()} Credits · 1 Credit = ₹1
            </p>
            <p className="text-sm text-gray-500 dark:text-muted mb-8">
              Use balance to book artists, ring calls, and access premium features.
            </p>
          </div>
          <button 
            className="w-full bg-white dark:bg-background border border-gray-200 dark:border-border text-gray-900 dark:text-foreground rounded-xl font-medium py-3.5 shadow-sm transition-all hover:opacity-90 relative z-10 flex items-center justify-center gap-2" 
            onClick={() => setShowTopUpModal(true)}
          >
            <TrendingUp className="w-5 h-5 text-green-500" />
            Top Up Credits
          </button>
        </div>
      </div>

      {/* ST ID PROTOCOL SELF-CUSTODY WALLETS */}
      <div className="pt-2">
        <STWalletManager />
      </div>

      {/* WITHDRAWAL MODAL */}
      <AnimatePresence>
        {showWithdrawModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[600] bg-black/60 backdrop-blur-sm flex items-center justify-center p-6"
          >
            <motion.div
              initial={{ scale: 0.95, y: 10, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.95, y: 10, opacity: 0 }}
              className="bg-white dark:bg-surface border border-gray-100 dark:border-border shadow-xl rounded-2xl p-8 max-w-sm w-full relative"
            >
              <button 
                onClick={() => setShowWithdrawModal(false)} 
                className="absolute top-4 right-4 p-2 text-gray-400 hover:text-gray-900 dark:hover:text-white rounded-full transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
              
              <div className="mb-8">
                <h2 className="text-2xl font-semibold text-gray-900 dark:text-foreground tracking-tight">Withdraw Funds</h2>
                <p className="text-sm text-gray-500 mt-1">Transfer earnings to your bank account.</p>
              </div>

              <div className="space-y-5">
                <div>
                  <label className="text-sm font-medium text-gray-700 dark:text-muted block mb-1.5">UPI ID (VPA)</label>
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="user@upi"
                    className="w-full bg-gray-50 dark:bg-background border border-gray-200 dark:border-border rounded-xl p-3.5 text-sm outline-none focus:border-gray-900 dark:focus:border-foreground transition-colors"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700 dark:text-muted block mb-1.5">Amount (INR)</label>
                  <input
                    type="number"
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(Number(e.target.value))}
                    max={withdrawable}
                    className="w-full bg-gray-50 dark:bg-background border border-gray-200 dark:border-border rounded-xl p-3.5 text-lg font-medium outline-none focus:border-gray-900 dark:focus:border-foreground transition-colors"
                  />
                  <p className="text-xs text-gray-500 mt-2 flex justify-between">
                    <span>Available: ₹{withdrawable}</span>
                    <button 
                      className="text-blue-500 hover:text-blue-600 font-medium" 
                      onClick={() => setWithdrawAmount(withdrawable)}
                    >
                      Max
                    </button>
                  </p>
                </div>

                <button
                  onClick={handleWithdrawRequest}
                  disabled={isProcessing || !upiId || withdrawAmount <= 0}
                  className="w-full mt-4 bg-gray-900 dark:bg-foreground text-white dark:text-background py-3.5 rounded-xl font-medium transition-all hover:opacity-90 disabled:opacity-50 flex justify-center items-center"
                >
                  {isProcessing ? 'Processing...' : 'Confirm Withdrawal'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {/* TOP UP MODAL */}
        {showTopUpModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[600] bg-black/60 backdrop-blur-sm flex items-center justify-center p-6"
          >
            <motion.div
              initial={{ scale: 0.95, y: 10, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.95, y: 10, opacity: 0 }}
              className="bg-white dark:bg-surface border border-gray-100 dark:border-border shadow-xl rounded-2xl p-8 max-w-md w-full relative"
            >
              <button 
                onClick={() => setShowTopUpModal(false)} 
                className="absolute top-4 right-4 p-2 text-gray-400 hover:text-gray-900 dark:hover:text-white rounded-full transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
              
              <div className="mb-8">
                <h2 className="text-2xl font-semibold text-gray-900 dark:text-foreground tracking-tight">Top Up Credits</h2>
                <p className="text-sm text-gray-500 mt-1">1 Credit = ₹1. Choose an amount to recharge.</p>
              </div>

              <div className="grid grid-cols-2 gap-4 mb-8">
                {[100, 500, 1000, 5000].map((amount) => (
                  <button
                    key={amount}
                    onClick={() => handleRecharge(amount)}
                    disabled={isProcessing}
                    className="bg-gray-50 dark:bg-background border border-gray-200 dark:border-border p-4 rounded-xl flex flex-col items-center justify-center gap-1 hover:border-gray-900 dark:hover:border-foreground transition-all group disabled:opacity-50"
                  >
                    <span className="text-lg font-semibold text-gray-900 dark:text-foreground group-hover:text-green-500 transition-colors tabular-nums">
                      {formatCurrency(amount)}
                    </span>
                    <span className="text-xs text-gray-500 font-medium tabular-nums">{amount} Credits</span>
                  </button>
                ))}
              </div>

              <div className="bg-gray-50 dark:bg-background rounded-xl p-4 flex items-center gap-4 border border-gray-100 dark:border-border">
                <CreditCard className="w-8 h-8 text-blue-500 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-gray-900 dark:text-foreground">Secured by Razorpay</p>
                  <p className="text-[10px] text-gray-500 mt-0.5">Supports UPI, Cards, Netbanking & Wallets</p>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* NET WORTH & CREATIVE WEALTH MODAL */}
      <NetWorthModal
        isOpen={showNetWorthModal}
        onClose={() => setShowNetWorthModal(false)}
        username={username || 'creator'}
        liquidBalance={balance}
        withdrawable={withdrawable}
      />

      {AlertDialog}
    </div>
  );
}
