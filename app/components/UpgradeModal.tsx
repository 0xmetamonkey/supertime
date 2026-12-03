'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Check } from 'lucide-react';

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

  if (!isOpen) return null;

  const pricing = {
    pro: {
      name: 'Pro',
      price: billingCycle === 'weekly' ? '₹199' : '₹499',
      period: billingCycle === 'weekly' ? '/wk' : '/mo',
      subtext: billingCycle === 'weekly' ? 'Flexible weekly pass' : 'Billed monthly',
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
      price: billingCycle === 'weekly' ? '₹349' : '₹899',
      period: billingCycle === 'weekly' ? '/wk' : '/mo',
      subtext: billingCycle === 'weekly' ? 'Full VIP features' : 'Best value for creators',
      features: [
        '10% platform fee (keep 90% of earnings)',
        'Top of Queue Priority (Instant line-jumper)',
        'Direct DMs + Voice notes + Priority inbox',
        '1,500 call minutes / month',
        'Unlimited products & studio highlights',
        'Studio HD recording exports (No watermark)',
        'Verified VIP badge & live camera frame ring',
      ],
    },
  };

  const handleUpgrade = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/payment/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'initiate',
          plan: selectedPlan,
          cycle: billingCycle,
        }),
      });
      const data = await res.json();
      if (data?.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      } else {
        alert(`Selected ${pricing[selectedPlan].name} (${billingCycle}).`);
      }
    } catch (e) {
      console.warn('Upgrade checkout error:', e);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 select-none">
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
              <h2 className="text-xl font-bold tracking-tight text-foreground">
                Upgrade Plan
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Lower fees, priority queue line-jumping & direct DMs.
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
                  <span className="font-semibold text-xs">Pro</span>
                  <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                    selectedPlan === 'pro' ? 'border-foreground bg-foreground text-background' : 'border-muted'
                  }`}>
                    {selectedPlan === 'pro' && <Check className="w-2 h-2 stroke-[3]" />}
                  </div>
                </div>
                <div className="text-base font-bold text-foreground">
                  {pricing.pro.price} <span className="text-[10px] text-muted font-normal">{pricing.pro.period}</span>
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
                  <div className="flex items-center gap-1">
                    <span className="font-semibold text-xs">Pro Plus</span>
                    <span className="text-[9px] font-medium bg-foreground/10 text-foreground px-1 py-0.2 rounded">
                      VIP
                    </span>
                  </div>
                  <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                    selectedPlan === 'pro_plus' ? 'border-foreground bg-foreground text-background' : 'border-muted'
                  }`}>
                    {selectedPlan === 'pro_plus' && <Check className="w-2 h-2 stroke-[3]" />}
                  </div>
                </div>
                <div className="text-base font-bold text-foreground">
                  {pricing.pro_plus.price} <span className="text-[10px] text-muted font-normal">{pricing.pro_plus.period}</span>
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
            disabled={isLoading}
            className="w-full py-2.5 px-4 rounded-xl bg-foreground text-background font-semibold text-xs hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer"
          >
            {isLoading
              ? 'Processing...'
              : `Continue with ${pricing[selectedPlan].name} · ${pricing[selectedPlan].price}${pricing[selectedPlan].period}`}
          </button>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
