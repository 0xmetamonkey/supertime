'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Check } from 'lucide-react';
import Link from 'next/link';
import { useAuth, useClerk, useUser } from '@clerk/nextjs';
import SupertimeLogo from '../components/SupertimeLogo';
import { useAlertDialog } from '../components/AlertDialog';
import { startPlanUpgrade, planSuccessMessage } from '../lib/planCheckout';
import { PLAN_CATALOG, PLAN_HOLIDAY_BADGE, formatInr, getPlanDisplayLabel } from '../lib/plans';
import { useWallet } from '../components/WalletContext';

export default function PricingClient({ countryCode }: { countryCode: string }) {
  const [selectedPlan, setSelectedPlan] = useState<'pro' | 'pro_plus'>('pro_plus');
  const [billingCycle, setBillingCycle] = useState<'weekly' | 'monthly'>('monthly');
  const [isLoading, setIsLoading] = useState(false);
  const { user } = useUser();
  const { isSignedIn } = useAuth();
  const { openSignIn } = useClerk();
  const { plan: currentPlan, loaded: walletLoaded } = useWallet();
  const currentPlanLabel = getPlanDisplayLabel(currentPlan);
  const isAlreadyOnSelected = walletLoaded && currentPlan === selectedPlan;
  const isHigherPlanActive =
    walletLoaded &&
    (currentPlan === 'pro_plus' || currentPlan === 'enterprise') &&
    selectedPlan === 'pro';
  const { alert: customAlert, AlertDialog } = useAlertDialog();

  const proEntry = PLAN_CATALOG.pro[billingCycle];
  const proPlusEntry = PLAN_CATALOG.pro_plus[billingCycle];

  const plans = {
    pro: {
      name: 'Pro',
      price: formatInr(proEntry.amount),
      regularPrice: proEntry.regularAmount ? formatInr(proEntry.regularAmount) : null,
      period: billingCycle === 'weekly' ? '/ week' : '/ month',
      subtext: billingCycle === 'weekly' ? 'Flexible weekly pass' : 'Billed monthly · Cancel anytime',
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
      period: billingCycle === 'weekly' ? '/ week' : '/ month',
      subtext: billingCycle === 'weekly' ? 'Full VIP pass' : 'Best value · Every VIP feature unlocked',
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
      openSignIn({ fallbackRedirectUrl: '/pricing', signUpFallbackRedirectUrl: '/pricing' });
      return;
    }

    setIsLoading(true);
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
      window.dispatchEvent(new Event('supertime:plan-upgraded'));
      const msg = planSuccessMessage(result);
      await customAlert({ ...msg, variant: 'success' });
      window.location.reload();
    } else if (result.status === 'failed') {
      await customAlert({ title: 'Upgrade failed', message: result.error, variant: 'error' });
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-sans selection:bg-foreground selection:text-background pb-28 antialiased">
      {/* Navigation */}
      <nav className="max-w-4xl mx-auto px-6 py-6 flex justify-between items-center border-b border-border/50">
        <Link href="/" className="flex items-center gap-2.5 group cursor-pointer select-none">
          <SupertimeLogo size="sm" variant="mark" />
          <span className="text-xl font-bold tracking-tight text-foreground">
            supertime.
          </span>
        </Link>
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard"
            className="text-xs font-medium text-muted hover:text-foreground transition-colors"
          >
            Dashboard
          </Link>
          <Link
            href="/"
            className="px-3 py-1.5 rounded-full bg-surface border border-border text-xs font-medium hover:border-foreground/30 transition-all"
          >
            Back Home
          </Link>
        </div>
      </nav>

      {/* Main View */}
      <main className="max-w-3xl mx-auto px-5 pt-14 text-center">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-2 mb-8"
        >
          <div className="flex items-center justify-center gap-2 flex-wrap mb-2">
            {PLAN_HOLIDAY_BADGE && (
              <div className="inline-flex items-center px-3 py-1 rounded-full bg-surface border border-border text-[11px] font-medium text-foreground">
                {PLAN_HOLIDAY_BADGE}
              </div>
            )}
            {walletLoaded && (
              <div className="inline-flex items-center px-3 py-1 rounded-full bg-foreground text-background text-[11px] font-semibold">
                Current Plan: {currentPlanLabel}
              </div>
            )}
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
            Upgrade Plan
          </h1>
          <p className="text-xs sm:text-sm text-muted max-w-md mx-auto">
            Choose your plan. Priority line-jumping, direct creator reach and longer calls.
          </p>

          {/* Billing Cycle Switcher */}
          <div className="pt-4 flex justify-center">
            <div className="inline-flex items-center p-1 rounded-xl bg-surface border border-border text-xs">
              <button
                type="button"
                onClick={() => setBillingCycle('weekly')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-all ${
                  billingCycle === 'weekly' ? 'bg-background text-foreground shadow-2xs' : 'text-muted hover:text-foreground'
                }`}
              >
                Weekly Pass
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-all flex items-center gap-1.5 ${
                  billingCycle === 'monthly' ? 'bg-background text-foreground shadow-2xs' : 'text-muted hover:text-foreground'
                }`}
              >
                <span>Monthly Pass</span>
                <span className="text-[10px] text-muted font-normal bg-foreground/5 px-1.5 py-0.5 rounded">Save 25%</span>
              </button>
            </div>
          </div>
        </motion.div>

        {/* 2 Options in Horizontal Layout */}
        <div className="grid sm:grid-cols-2 gap-4 text-left max-w-2xl mx-auto mb-8">
          {/* Pro */}
          <div
            onClick={() => setSelectedPlan('pro')}
            className={`p-6 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between ${
              selectedPlan === 'pro'
                ? 'border-foreground bg-foreground/[0.04]'
                : 'border-border/80 hover:border-border bg-surface/50'
            }`}
          >
            <div>
              <div className="flex justify-between items-center mb-2">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-base">Pro</span>
                  {walletLoaded && currentPlan === 'pro' && (
                    <span className="text-[10px] font-semibold bg-foreground text-background px-2 py-0.5 rounded-full">
                      Current
                    </span>
                  )}
                </div>
                <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                  selectedPlan === 'pro' ? 'border-foreground bg-foreground text-background' : 'border-muted'
                }`}>
                  {selectedPlan === 'pro' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </div>
              </div>
              <div className="flex items-baseline gap-2 flex-wrap">
                {plans.pro.regularPrice && (
                  <span className="text-sm text-muted/70 line-through font-medium">
                    {plans.pro.regularPrice}
                  </span>
                )}
                <div className="text-2xl font-bold">
                  {plans.pro.price} <span className="text-xs text-muted font-normal">{plans.pro.period}</span>
                </div>
              </div>
              <div className="text-xs text-muted mt-1">{plans.pro.subtext}</div>

              <div className="space-y-2 text-xs text-muted mt-5 pt-4 border-t border-border/40">
                {plans.pro.features.map((feat, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-foreground shrink-0" />
                    <span>{feat}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Pro Plus */}
          <div
            onClick={() => setSelectedPlan('pro_plus')}
            className={`p-6 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between ${
              selectedPlan === 'pro_plus'
                ? 'border-foreground bg-foreground/[0.04]'
                : 'border-border/80 hover:border-border bg-surface/50'
            }`}
          >
            <div>
              <div className="flex justify-between items-center mb-2">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-base">Pro Plus</span>
                  <span className="text-[10px] font-semibold bg-foreground/10 text-foreground px-1.5 py-0.5 rounded">
                    VIP
                  </span>
                  {walletLoaded && (currentPlan === 'pro_plus' || currentPlan === 'enterprise') && (
                    <span className="text-[10px] font-semibold bg-foreground text-background px-2 py-0.5 rounded-full">
                      Current
                    </span>
                  )}
                </div>
                <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                  selectedPlan === 'pro_plus' ? 'border-foreground bg-foreground text-background' : 'border-muted'
                }`}>
                  {selectedPlan === 'pro_plus' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </div>
              </div>
              <div className="flex items-baseline gap-2 flex-wrap">
                {plans.pro_plus.regularPrice && (
                  <span className="text-sm text-muted/70 line-through font-medium">
                    {plans.pro_plus.regularPrice}
                  </span>
                )}
                <div className="text-2xl font-bold">
                  {plans.pro_plus.price} <span className="text-xs text-muted font-normal">{plans.pro_plus.period}</span>
                </div>
              </div>
              <div className="text-xs text-muted mt-1">{plans.pro_plus.subtext}</div>

              <div className="space-y-2 text-xs text-muted mt-5 pt-4 border-t border-border/40">
                {plans.pro_plus.features.map((feat, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-foreground shrink-0" />
                    <span>{feat}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Upgrade Button */}
        <div className="max-w-2xl mx-auto mb-16">
          <button
            onClick={handleUpgrade}
            disabled={isLoading || isAlreadyOnSelected || isHigherPlanActive}
            className="w-full py-3.5 px-6 rounded-xl bg-foreground text-background font-semibold text-sm hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading
              ? 'Opening secure payment…'
              : isAlreadyOnSelected
                ? `Current Plan · ${plans[selectedPlan].name}`
                : isHigherPlanActive
                  ? `You're already on ${currentPlanLabel}`
                  : `Upgrade to ${plans[selectedPlan].name} · ${plans[selectedPlan].price}${plans[selectedPlan].period}`}
          </button>
        </div>

        {/* Full Plan Comparison Table */}
        <div className="max-w-2xl mx-auto text-left pt-6 border-t border-border/50">
          <h2 className="text-lg font-bold text-foreground mb-4">
            Plan Comparison
          </h2>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-border bg-surface/70 text-foreground font-semibold">
                  <th className="p-3">Feature</th>
                  <th className="p-3 text-center">Free</th>
                  <th className="p-3 text-center">Pro</th>
                  <th className="p-3 text-center">Pro Plus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50 text-muted">
                <tr>
                  <td className="p-3 font-medium text-foreground">Weekly Pass</td>
                  <td className="p-3 text-center">₹0</td>
                  <td className="p-3 text-center">
                    {PLAN_CATALOG.pro.weekly.regularAmount && (
                      <span className="line-through text-muted/60 mr-1.5">
                        {formatInr(PLAN_CATALOG.pro.weekly.regularAmount)}
                      </span>
                    )}
                    <span className="text-foreground font-medium">{formatInr(PLAN_CATALOG.pro.weekly.amount)} / wk</span>
                  </td>
                  <td className="p-3 text-center">
                    {PLAN_CATALOG.pro_plus.weekly.regularAmount && (
                      <span className="line-through text-muted/60 mr-1.5">
                        {formatInr(PLAN_CATALOG.pro_plus.weekly.regularAmount)}
                      </span>
                    )}
                    <span className="text-foreground font-medium">{formatInr(PLAN_CATALOG.pro_plus.weekly.amount)} / wk</span>
                  </td>
                </tr>
                <tr>
                  <td className="p-3 font-medium text-foreground">Monthly Pass</td>
                  <td className="p-3 text-center">₹0</td>
                  <td className="p-3 text-center">
                    {PLAN_CATALOG.pro.monthly.regularAmount && (
                      <span className="line-through text-muted/60 mr-1.5">
                        {formatInr(PLAN_CATALOG.pro.monthly.regularAmount)}
                      </span>
                    )}
                    <span className="text-foreground font-medium">{formatInr(PLAN_CATALOG.pro.monthly.amount)} / mo</span>
                  </td>
                  <td className="p-3 text-center">
                    {PLAN_CATALOG.pro_plus.monthly.regularAmount && (
                      <span className="line-through text-muted/60 mr-1.5">
                        {formatInr(PLAN_CATALOG.pro_plus.monthly.regularAmount)}
                      </span>
                    )}
                    <span className="text-foreground font-medium">{formatInr(PLAN_CATALOG.pro_plus.monthly.amount)} / mo</span>
                  </td>
                </tr>
                <tr>
                  <td className="p-3 font-medium text-foreground">Supertalks Queue Priority</td>
                  <td className="p-3 text-center">Standard Queue</td>
                  <td className="p-3 text-center">Priority Queue</td>
                  <td className="p-3 text-center text-foreground font-semibold">Instant (Line Jumper)</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium text-foreground">Direct DMs</td>
                  <td className="p-3 text-center">Paid (free via Profile if enabled)</td>
                  <td className="p-3 text-center">Paid (free via Profile if enabled)</td>
                  <td className="p-3 text-center text-foreground font-semibold">Paid (free via Profile if enabled)</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium text-foreground">Rewind &amp; Location Controls</td>
                  <td className="p-3 text-center">Standard geo</td>
                  <td className="p-3 text-center">Rewind + Hide location</td>
                  <td className="p-3 text-center text-foreground font-semibold">Rewind + Hide + Custom city</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium text-foreground">Digital Store Products</td>
                  <td className="p-3 text-center">1 product</td>
                  <td className="p-3 text-center">5 products</td>
                  <td className="p-3 text-center text-foreground font-semibold">Unlimited</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium text-foreground">Custom Button Accent</td>
                  <td className="p-3 text-center">5 presets</td>
                  <td className="p-3 text-center">Any custom hex</td>
                  <td className="p-3 text-center text-foreground font-semibold">Any custom hex</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium text-foreground">Video Recording Exports</td>
                  <td className="p-3 text-center">Free · Watermarked</td>
                  <td className="p-3 text-center">Free · No Watermark</td>
                  <td className="p-3 text-center text-foreground font-semibold">Free · No Watermark</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium text-foreground">Identity &amp; Status</td>
                  <td className="p-3 text-center">Standard</td>
                  <td className="p-3 text-center">PRO Ring &amp; Badge</td>
                  <td className="p-3 text-center text-foreground font-semibold">Verified VIP Ring &amp; Badge</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* The take rate really is flat today, so say so instead of implying a
              discount that the payment routes never apply. */}
          <p className="mt-3 text-[11px] text-muted">
            Platform fee is a flat 20% on every plan — you keep 80%. Upgrades buy queue
            priority, direct creator reach and higher limits, not a lower take rate.
          </p>

          <div className="mt-6 rounded-2xl border border-border bg-surface/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-foreground">Managing a company or team?</div>
              <p className="text-[11px] text-muted">
                Capture client calls with two-party consent, provision unlimited seats, and run custom onboarding.
              </p>
            </div>
            <Link
              href="/enterprise"
              className="inline-flex items-center justify-center px-4 py-2 rounded-full bg-foreground text-background text-xs font-semibold hover:opacity-90 transition-opacity shrink-0"
            >
              Supertime Enterprise →
            </Link>
          </div>
        </div>
      </main>

      {/* Upgrade outcome dialog */}
      {AlertDialog}
    </div>
  );
}
