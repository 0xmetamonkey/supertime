'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Minus } from 'lucide-react';
import Link from 'next/link';
import { useClerk, useUser } from '@clerk/nextjs';
import SupertimeLogo from '../components/SupertimeLogo';
import { useAlertDialog } from '../components/AlertDialog';
import { startPlanUpgrade, planSuccessMessage } from '../lib/planCheckout';
import { useWallet } from '../components/WalletContext';
import WalletPill from '../components/WalletPill';
import { PLAN_CATALOG } from '../lib/plans';

export default function PricingClient({ countryCode }: { countryCode: string }) {
  const [selectedPlan, setSelectedPlan] = useState<'pro' | 'pro_plus'>('pro_plus');
  const [billingCycle, setBillingCycle] = useState<'weekly' | 'monthly'>('monthly');
  const [isLoading, setIsLoading] = useState(false);
  const { user, isSignedIn } = useUser();
  const { openSignIn } = useClerk();
  const { alert: customAlert, AlertDialog } = useAlertDialog();
  const { currency, formatCurrency } = useWallet();

  const plans = {
    pro: {
      name: 'Pro',
      price: currency === 'INR'
        ? (billingCycle === 'weekly' ? '₹199' : '₹499')
        : formatCurrency(PLAN_CATALOG.pro[billingCycle].amount),
      period: billingCycle === 'weekly' ? '/ week' : '/ month',
      subtext: billingCycle === 'weekly' ? 'Flexible weekly pass' : 'Billed monthly · Cancel anytime',
      features: [
        '15% platform fee (keep 85% vs 80% on Free)',
        'Priority matching queue in Supertalks',
        'Direct DMs with any creator',
        '500 call minutes / month',
        'Up to 5 digital products & studio highlights',
        'Pro badge on profile',
      ],
    },
    pro_plus: {
      name: 'Pro Plus',
      price: currency === 'INR'
        ? (billingCycle === 'weekly' ? '₹349' : '₹899')
        : formatCurrency(PLAN_CATALOG.pro_plus[billingCycle].amount),
      period: billingCycle === 'weekly' ? '/ week' : '/ month',
      subtext: billingCycle === 'weekly' ? 'Full VIP pass' : 'Best value · Maximum earnings retention',
      features: [
        '10% platform fee (keep 90% of all earnings)',
        'Top of Queue Priority (Instant line-jumper)',
        'Direct DMs + Voice notes + Priority inbox ranking',
        '1,500 call minutes / month',
        'Unlimited products & studio highlights',
        'Studio HD recording exports (No watermark)',
        'Verified VIP badge & live camera frame ring',
      ],
    },
  };

  const handleUpgrade = async () => {
    if (!isSignedIn) {
      openSignIn({ afterSignInUrl: '/pricing', afterSignUpUrl: '/pricing' });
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
          <WalletPill />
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
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
            Upgrade Plan
          </h1>
          <p className="text-xs sm:text-sm text-muted max-w-md mx-auto">
            Choose your plan. Lower platform fees, priority line-jumping & direct creator reach.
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
                <span className="font-semibold text-base">Pro</span>
                <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                  selectedPlan === 'pro' ? 'border-foreground bg-foreground text-background' : 'border-muted'
                }`}>
                  {selectedPlan === 'pro' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </div>
              </div>
              <div className="text-2xl font-bold">
                {plans.pro.price} <span className="text-xs text-muted font-normal">{plans.pro.period}</span>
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
                </div>
                <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                  selectedPlan === 'pro_plus' ? 'border-foreground bg-foreground text-background' : 'border-muted'
                }`}>
                  {selectedPlan === 'pro_plus' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </div>
              </div>
              <div className="text-2xl font-bold">
                {plans.pro_plus.price} <span className="text-xs text-muted font-normal">{plans.pro_plus.period}</span>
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
            disabled={isLoading}
            className="w-full py-3.5 px-6 rounded-xl bg-foreground text-background font-semibold text-sm hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer shadow-sm"
          >
            {isLoading
              ? 'Opening secure payment…'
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
                  <td className="p-3 font-medium text-foreground">Platform Fee (Take Rate)</td>
                  <td className="p-3 text-center">20% (Keep 80%)</td>
                  <td className="p-3 text-center">15% (Keep 85%)</td>
                  <td className="p-3 text-center text-foreground font-semibold">10% (Keep 90%)</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium text-foreground">Weekly Pass</td>
                  <td className="p-3 text-center">₹0</td>
                  <td className="p-3 text-center">₹199 / wk</td>
                  <td className="p-3 text-center">₹349 / wk</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium text-foreground">Monthly Pass</td>
                  <td className="p-3 text-center">₹0</td>
                  <td className="p-3 text-center">₹499 / mo</td>
                  <td className="p-3 text-center">₹899 / mo</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium text-foreground">Supertalks Queue Priority</td>
                  <td className="p-3 text-center">Standard Queue</td>
                  <td className="p-3 text-center">Priority Queue</td>
                  <td className="p-3 text-center text-foreground font-semibold">Instant (Line Jumper)</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium text-foreground">Direct DMs</td>
                  <td className="p-3 text-center">Past callers only</td>
                  <td className="p-3 text-center">Direct with any user</td>
                  <td className="p-3 text-center text-foreground font-semibold">Direct + Voice + Priority Inbox</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium text-foreground">Call Allowance</td>
                  <td className="p-3 text-center">60 mins / mo</td>
                  <td className="p-3 text-center">500 mins / mo</td>
                  <td className="p-3 text-center text-foreground font-semibold">1,500 mins / mo</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium text-foreground">Digital Store Products</td>
                  <td className="p-3 text-center">1 product</td>
                  <td className="p-3 text-center">5 products</td>
                  <td className="p-3 text-center text-foreground font-semibold">Unlimited</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium text-foreground">Studio Highlights</td>
                  <td className="p-3 text-center">1 highlight</td>
                  <td className="p-3 text-center">5 highlights</td>
                  <td className="p-3 text-center text-foreground font-semibold">Unlimited</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium text-foreground">Video Recording Exports</td>
                  <td className="p-3 text-center">Watermarked (720p)</td>
                  <td className="p-3 text-center">Watermarked (1080p)</td>
                  <td className="p-3 text-center text-foreground font-semibold">No Watermark (Studio 1080p60)</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium text-foreground">Identity & Status</td>
                  <td className="p-3 text-center">Standard</td>
                  <td className="p-3 text-center">Pro Badge</td>
                  <td className="p-3 text-center text-foreground font-semibold">Verified VIP Ring & Badge</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Upgrade outcome dialog */}
      {AlertDialog}
    </div>
  );
}
