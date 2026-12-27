'use client';

import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Check } from 'lucide-react';
import { useAuth, useClerk, useUser } from '@clerk/nextjs';
import { startPlanUpgrade, planSuccessMessage } from '@/app/lib/planCheckout';
import { PLAN_CATALOG, PLAN_HOLIDAY_BADGE, formatInr, getPlanDisplayLabel } from '@/app/lib/plans';
import { useWallet } from './WalletContext';

interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export type PlanTier = 'pro' | 'pro_plus';
export type BillingCycle = 'weekly' | 'monthly';

export default function UpgradeModal({ isOpen, onClose }: UpgradeModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<PlanTier>('pro');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('weekly');
  const [isLoading, setIsLoading] = useState(false);
  const [status, setStatus] = useState<{ title: string; message: string; variant: 'success' | 'error' } | null>(null);
  const { isSignedIn } = useAuth();
  const { openSignIn } = useClerk();
  const { user } = useUser();
  const { plan: currentPlan, loaded: walletLoaded } = useWallet();
  const currentPlanLabel = getPlanDisplayLabel(currentPlan);
  const isAlreadyOnSelected = walletLoaded && currentPlan === selectedPlan;
  const isHigherPlanActive =
    walletLoaded &&
    (currentPlan === 'pro_plus' || currentPlan === 'enterprise') &&
    selectedPlan === 'pro';

  if (!isOpen) return null;

  const proEntry = PLAN_CATALOG.pro[billingCycle];
  const proPlusEntry = PLAN_CATALOG.pro_plus[billingCycle];

  const pricing = {
    pro: {
      name: 'Pro',
      price: formatInr(proEntry.amount),
      regularPrice: proEntry.regularAmount ? formatInr(proEntry.regularAmount) : null,
      period: billingCycle === 'weekly' ? '/wk' : '/mo',
      subtext: billingCycle === 'weekly' ? 'Flexible weekly pass' : 'Billed monthly',
      features: [
        'Priority matching queue in Supertalks',
        'Watermark-free video recordings & local archive',
        'Rewind to previous partner & hide location',
        'Custom hex button accent colors on your profile',
        'Up to 5 digital products & PRO call badge',
      ],
    },
    pro_plus: {
      name: 'Pro Plus',
      price: formatInr(proPlusEntry.amount),
      regularPrice: proPlusEntry.regularAmount ? formatInr(proPlusEntry.regularAmount) : null,
      period: billingCycle === 'weekly' ? '/wk' : '/mo',
      subtext: billingCycle === 'weekly' ? 'Full VIP features' : 'Best value for creators',
      features: [
        'Top of Queue Priority in Supertalks',
        'Watermark-free video recordings & local archive',
        'Rewind, hide & custom city location',
        'Unlimited digital store products',
        'Verified VIP badge & live avatar ring',
      ],
    },
  };

  const handleUpgrade = async () => {
    if (!isSignedIn) {
      const url = typeof window !== 'undefined' ? window.location.pathname : '/';
      openSignIn({ fallbackRedirectUrl: url, signUpFallbackRedirectUrl: url });
      return;
    }

    setIsLoading(true);
    setStatus(null);
    const result = await startPlanUpgrade({
      plan: selectedPlan,
      cycle: billingCycle,
      prefill: {
        email: user?.primaryEmailAddress?.emailAddress,
        name: user?.fullName || undefined,
      },
    });
    setIsLoading(false);

    if (result.status === 'paid') {
      // RouletteStage reads isPro from /api/wallet — tell it to refetch instead of
      // reloading the page, which would drop the live call.
      window.dispatchEvent(new Event('supertime:plan-upgraded'));
      setStatus({ ...planSuccessMessage(result), variant: 'success' });
    } else if (result.status === 'failed') {
      setStatus({ title: 'Upgrade failed', message: result.error, variant: 'error' });
    }
  };

  const modal = (
    <AnimatePresence>
      <div className="fixed inset-0 z-[600] flex items-center justify-center p-4 select-none">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        />

        {/* Modal Card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.98, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.98, y: 10 }}
          transition={{ duration: 0.15 }}
          className="relative w-full max-w-lg rounded-2xl bg-surface border border-border p-6 shadow-2xl text-foreground z-10"
        >
          {/* Close Button */}
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 rounded-lg text-muted hover:text-foreground hover:bg-background transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Header & Billing Cycle Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-4 border-b border-border/50">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-bold tracking-tight text-foreground">
                  Upgrade Plan
                </h2>
                {walletLoaded && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-foreground text-background">
                    Current: {currentPlanLabel}
                  </span>
                )}
                {PLAN_HOLIDAY_BADGE && (
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-background border border-border text-muted">
                    {PLAN_HOLIDAY_BADGE}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted mt-0.5">
                Priority queue line-jumping, direct DMs & longer calls.
              </p>
            </div>

            {/* Weekly vs Monthly Toggle */}
            <div className="flex items-center p-0.5 rounded-lg bg-background border border-border shrink-0 self-start sm:self-auto text-xs">
              <button
                type="button"
                onClick={() => setBillingCycle('weekly')}
                className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                  billingCycle === 'weekly' ? 'bg-surface text-foreground shadow-2xs' : 'text-muted hover:text-foreground'
                }`}
              >
                Weekly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`px-2.5 py-1 rounded-md font-semibold transition-all flex items-center gap-1 ${
                  billingCycle === 'monthly' ? 'bg-surface text-foreground shadow-2xs' : 'text-muted hover:text-foreground'
                }`}
              >
                <span>Monthly</span>
                <span className="text-[10px] text-muted font-normal">-25%</span>
              </button>
            </div>
          </div>

          {/* Two Options in Horizontal Layout */}
          <div className="grid grid-cols-2 gap-3 mb-6">
            {/* Pro */}
            <div
              onClick={() => setSelectedPlan('pro')}
              className={`p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                selectedPlan === 'pro'
                  ? 'border-foreground bg-foreground/[0.04]'
                  : 'border-border/80 hover:border-border'
              }`}
            >
              <div>
                <div className="flex justify-between items-center mb-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-xs">Pro</span>
                    {walletLoaded && currentPlan === 'pro' && (
                      <span className="text-[9px] font-semibold bg-foreground text-background px-1.5 py-0.2 rounded">
                        Current
                      </span>
                    )}
                  </div>
                  <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                    selectedPlan === 'pro' ? 'border-foreground bg-foreground text-background' : 'border-muted'
                  }`}>
                    {selectedPlan === 'pro' && <Check className="w-2 h-2 stroke-[3]" />}
                  </div>
                </div>
                <div className="flex items-baseline gap-1.5 flex-wrap">
                  {pricing.pro.regularPrice && (
                    <span className="text-[11px] text-muted/70 line-through font-normal">
                      {pricing.pro.regularPrice}
                    </span>
                  )}
                  <div className="text-base font-bold text-foreground">
                    {pricing.pro.price} <span className="text-[10px] text-muted font-normal">{pricing.pro.period}</span>
                  </div>
                </div>
                <div className="text-[10px] text-muted mt-0.5">{pricing.pro.subtext}</div>

                <div className="space-y-1.5 text-[10px] text-muted mt-3 pt-2.5 border-t border-border/40">
                  {pricing.pro.features.map((feat, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <Check className="w-2.5 h-2.5 text-foreground shrink-0" />
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Pro Plus */}
            <div
              onClick={() => setSelectedPlan('pro_plus')}
              className={`p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                selectedPlan === 'pro_plus'
                  ? 'border-foreground bg-foreground/[0.04]'
                  : 'border-border/80 hover:border-border'
              }`}
            >
              <div>
                <div className="flex justify-between items-center mb-1">
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className="font-semibold text-xs">Pro Plus</span>
                    <span className="text-[9px] font-medium bg-foreground/10 text-foreground px-1 py-0.2 rounded">
                      VIP
                    </span>
                    {walletLoaded && (currentPlan === 'pro_plus' || currentPlan === 'enterprise') && (
                      <span className="text-[9px] font-semibold bg-foreground text-background px-1.5 py-0.2 rounded">
                        Current
                      </span>
                    )}
                  </div>
                  <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                    selectedPlan === 'pro_plus' ? 'border-foreground bg-foreground text-background' : 'border-muted'
                  }`}>
                    {selectedPlan === 'pro_plus' && <Check className="w-2 h-2 stroke-[3]" />}
                  </div>
                </div>
                <div className="flex items-baseline gap-1.5 flex-wrap">
                  {pricing.pro_plus.regularPrice && (
                    <span className="text-[11px] text-muted/70 line-through font-normal">
                      {pricing.pro_plus.regularPrice}
                    </span>
                  )}
                  <div className="text-base font-bold text-foreground">
                    {pricing.pro_plus.price} <span className="text-[10px] text-muted font-normal">{pricing.pro_plus.period}</span>
                  </div>
                </div>
                <div className="text-[10px] text-muted mt-0.5">{pricing.pro_plus.subtext}</div>

                <div className="space-y-1.5 text-[10px] text-muted mt-3 pt-2.5 border-t border-border/40">
                  {pricing.pro_plus.features.map((feat, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <Check className="w-2.5 h-2.5 text-foreground shrink-0" />
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Action CTA */}
          <button
            onClick={handleUpgrade}
            disabled={isLoading || status?.variant === 'success' || isAlreadyOnSelected || isHigherPlanActive}
            className="w-full py-2.5 px-4 rounded-xl bg-foreground text-background font-semibold text-xs hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading
              ? 'Opening secure payment…'
              : isAlreadyOnSelected
                ? `Current Plan · ${pricing[selectedPlan].name}`
                : isHigherPlanActive
                  ? `You're already on ${currentPlanLabel}`
                  : status?.variant === 'success'
                    ? `${pricing[selectedPlan].name} is active`
                    : `Continue with ${pricing[selectedPlan].name} · ${pricing[selectedPlan].price}${pricing[selectedPlan].period}`}
          </button>

          {status && (
            <div
              className={`mt-3 rounded-xl border px-3 py-2.5 text-[11px] leading-relaxed ${
                status.variant === 'success'
                  ? 'border-emerald-500/30 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                  : 'border-rose-500/30 bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400'
              }`}
            >
              <p className="font-semibold">{status.title}</p>
              <p className="mt-0.5 opacity-90">{status.message}</p>
              {/* Explicit way out. Without it the only affordance is the X, and
                  the CTA still reads "Continue with …", which looks like the
                  purchase did nothing. */}
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (status.variant === 'success') {
                      onClose();
                    } else {
                      setStatus(null);
                    }
                  }}
                  className="px-3 py-1 rounded-lg bg-foreground text-background text-[11px] font-semibold hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer"
                >
                  {status.variant === 'success' ? 'Okay' : 'Try again'}
                </button>
                {status.variant === 'success' && (
                  <button
                    type="button"
                    onClick={() => setStatus(null)}
                    className="px-2 py-1 rounded-lg text-[11px] text-muted hover:text-foreground transition-colors cursor-pointer"
                  >
                    Stay here
                  </button>
                )}
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modal, document.body);
}
