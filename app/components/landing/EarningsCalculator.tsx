'use client';

import React, { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Sparkles, ArrowRight, Zap, TrendingUp, Clock, DollarSign, ShieldCheck } from 'lucide-react';

interface EarningsCalculatorProps {
  onClaimClick?: () => void;
}

export default function EarningsCalculator({ onClaimClick }: EarningsCalculatorProps) {
  const [currency, setCurrency] = useState<'INR' | 'USD'>('INR');
  const [pricingMode, setPricingMode] = useState<'per_min' | 'per_session'>('per_min');
  
  // INR defaults
  const [ratePerMinINR, setRatePerMinINR] = useState<number>(60); // ₹60/min
  const [ratePerSessionINR, setRatePerSessionINR] = useState<number>(1000); // ₹1,000/session
  
  // USD defaults
  const [ratePerMinUSD, setRatePerMinUSD] = useState<number>(1.5); // $1.50/min
  const [ratePerSessionUSD, setRatePerSessionUSD] = useState<number>(35); // $35/session

  const [sessionLength, setSessionLength] = useState<number>(15); // minutes
  const [callsPerWeek, setCallsPerWeek] = useState<number>(8); // calls/week

  const isINR = currency === 'INR';
  const currencySymbol = isINR ? '₹' : '$';

  // Calculate earnings
  const { weekly, monthly, yearly, hoursPerWeek } = useMemo(() => {
    let perCall = 0;
    if (pricingMode === 'per_min') {
      const rate = isINR ? ratePerMinINR : ratePerMinUSD;
      perCall = rate * sessionLength;
    } else {
      perCall = isINR ? ratePerSessionINR : ratePerSessionUSD;
    }

    const week = perCall * callsPerWeek;
    const month = week * 4.33; // Average weeks per month
    const year = month * 12;
    const hours = (callsPerWeek * sessionLength) / 60;

    return {
      weekly: Math.round(week),
      monthly: Math.round(month),
      yearly: Math.round(year),
      hoursPerWeek: Number(hours.toFixed(1))
    };
  }, [pricingMode, isINR, ratePerMinINR, ratePerMinUSD, ratePerSessionINR, ratePerSessionUSD, sessionLength, callsPerWeek]);

  const formatNumber = (num: number) => {
    return isINR ? num.toLocaleString('en-IN') : num.toLocaleString('en-US');
  };

  return (
    <div className="w-full max-w-5xl mx-auto rounded-3xl bg-surface border border-border p-6 sm:p-8 md:p-10 shadow-sm relative overflow-hidden">
      {/* Header */}
      <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 pb-6 border-b border-border/60">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface border border-border text-foreground text-xs font-medium uppercase tracking-wider mb-2">
            <Sparkles className="w-3.5 h-3.5 text-muted" />
            <span>Interactive Calculator</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Estimate Your Earnings
          </h2>
          <p className="text-sm text-muted mt-1 max-w-lg">
            See how much you can earn sharing your knowledge, coaching, or art on Supertime.
          </p>
        </div>

        {/* Currency Switcher */}
        <div className="flex items-center gap-1 p-1 bg-background border border-border rounded-xl self-start md:self-auto shrink-0 shadow-2xs">
          <button
            type="button"
            onClick={() => setCurrency('INR')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              isINR ? 'bg-foreground text-background shadow-xs' : 'text-muted hover:text-foreground'
            }`}
          >
            ₹ INR
          </button>
          <button
            type="button"
            onClick={() => setCurrency('USD')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              !isINR ? 'bg-foreground text-background shadow-xs' : 'text-muted hover:text-foreground'
            }`}
          >
            $ USD
          </button>
        </div>
      </div>

      {/* Calculator Grid */}
      <div className="grid lg:grid-cols-12 gap-8 relative z-10">
        {/* Left Inputs Column (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Mode Selector */}
          <div>
            <label className="text-xs font-semibold text-muted uppercase tracking-wider block mb-2">
              Pricing Structure
            </label>
            <div className="grid grid-cols-2 gap-2 bg-background border border-border p-1 rounded-2xl">
              <button
                type="button"
                onClick={() => setPricingMode('per_min')}
                className={`py-2 px-3 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  pricingMode === 'per_min'
                    ? 'bg-foreground text-background shadow-xs'
                    : 'text-muted hover:text-foreground'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Rate Per Minute</span>
              </button>
              <button
                type="button"
                onClick={() => setPricingMode('per_session')}
                className={`py-2 px-3 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  pricingMode === 'per_session'
                    ? 'bg-foreground text-background shadow-xs'
                    : 'text-muted hover:text-foreground'
                }`}
              >
                <DollarSign className="w-3.5 h-3.5" />
                <span>Flat Per Session</span>
              </button>
            </div>
          </div>

          {/* Rate Slider */}
          <div className="p-4 sm:p-5 rounded-2xl bg-background border border-border shadow-xs space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-xs font-semibold text-muted uppercase tracking-wider">
                {pricingMode === 'per_min' ? 'Your Rate Per Minute' : 'Your Rate Per Call'}
              </span>
              <span className="text-base sm:text-lg font-bold text-foreground">
                {currencySymbol}
                {pricingMode === 'per_min' 
                  ? (isINR ? ratePerMinINR : ratePerMinUSD.toFixed(2)) 
                  : (isINR ? ratePerSessionINR : ratePerSessionUSD)}
                {pricingMode === 'per_min' && <span className="text-xs font-normal text-muted">/min</span>}
              </span>
            </div>

            {pricingMode === 'per_min' ? (
              <input
                type="range"
                min={isINR ? 20 : 0.5}
                max={isINR ? 250 : 5.0}
                step={isINR ? 5 : 0.25}
                value={isINR ? ratePerMinINR : ratePerMinUSD}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (isINR) setRatePerMinINR(val);
                  else setRatePerMinUSD(val);
                }}
                className="w-full accent-foreground cursor-pointer h-2 bg-neutral-200 dark:bg-neutral-800 rounded-lg"
              />
            ) : (
              <input
                type="range"
                min={isINR ? 300 : 10}
                max={isINR ? 5000 : 150}
                step={isINR ? 50 : 5}
                value={isINR ? ratePerSessionINR : ratePerSessionUSD}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (isINR) setRatePerSessionINR(val);
                  else setRatePerSessionUSD(val);
                }}
                className="w-full accent-foreground cursor-pointer h-2 bg-neutral-200 dark:bg-neutral-800 rounded-lg"
              />
            )}

            <div className="flex justify-between text-[11px] text-muted">
              {pricingMode === 'per_min' ? (
                <>
                  <span>{isINR ? '₹20/min (Budget)' : '$0.50/min'}</span>
                  <span>{isINR ? '₹75–₹100/min (Typical)' : '$1.50–$2.50/min'}</span>
                  <span>{isINR ? '₹250+/min (Expert)' : '$5.00+/min'}</span>
                </>
              ) : (
                <>
                  <span>{isINR ? '₹300/call (Starter)' : '$10/call'}</span>
                  <span>{isINR ? '₹1,000–₹2,000/call (Typical)' : '$35–$60/call'}</span>
                  <span>{isINR ? '₹5,000+/call (Expert)' : '$150+/call'}</span>
                </>
              )}
            </div>
          </div>

          {/* Session Length (if per-min mode) */}
          {pricingMode === 'per_min' && (
            <div>
              <label className="text-xs font-semibold text-muted uppercase tracking-wider block mb-2">
                Typical Call Length
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[15, 30, 45, 60].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setSessionLength(mins)}
                    className={`py-2 px-2 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
                      sessionLength === mins
                        ? 'border-foreground bg-foreground text-background shadow-xs'
                        : 'border-border bg-background text-muted hover:text-foreground'
                    }`}
                  >
                    {mins} mins
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Calls Per Week Slider */}
          <div className="p-4 sm:p-5 rounded-2xl bg-background border border-border shadow-xs space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-xs font-semibold text-muted uppercase tracking-wider">
                Calls You Take Per Week
              </span>
              <span className="text-base sm:text-lg font-bold text-foreground">
                {callsPerWeek} {callsPerWeek === 1 ? 'call' : 'calls'}/wk
              </span>
            </div>

            <input
              type="range"
              min={1}
              max={30}
              step={1}
              value={callsPerWeek}
              onChange={(e) => setCallsPerWeek(parseInt(e.target.value, 10))}
              className="w-full accent-foreground cursor-pointer h-2 bg-neutral-200 dark:bg-neutral-800 rounded-lg"
            />

            <div className="flex justify-between text-[11px] text-muted">
              <span>1 call (Casual)</span>
              <span>8 calls (~3-4 hrs/wk)</span>
              <span>30 calls (Full-time)</span>
            </div>
          </div>
        </div>

        {/* Right Output Card (5 cols) */}
        <div className="lg:col-span-5 flex flex-col justify-between p-6 sm:p-7 rounded-3xl bg-neutral-900 text-white dark:bg-neutral-950 border border-neutral-800 shadow-xl relative overflow-hidden">
          <div className="space-y-6 relative z-10">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-neutral-300 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5" />
                Your Estimated Potential
              </span>
              <span className="text-xs px-2.5 py-1 rounded-full bg-white/10 text-neutral-300 font-medium">
                ~{hoursPerWeek} hrs/week
              </span>
            </div>

            {/* Monthly Highlight */}
            <div className="space-y-1">
              <div className="text-xs text-neutral-400 font-medium">Monthly Potential</div>
              <div className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white">
                {currencySymbol}{formatNumber(monthly)}
                <span className="text-sm font-semibold text-neutral-400 ml-1">/mo</span>
              </div>
              <p className="text-xs text-neutral-400 pt-1">
                Taking just {callsPerWeek} calls every week.
              </p>
            </div>

            {/* Breakdown stats */}
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/10">
              <div className="p-3 rounded-xl bg-white/5 border border-white/5">
                <div className="text-[11px] font-medium text-neutral-400">Weekly</div>
                <div className="text-base sm:text-lg font-bold text-white mt-0.5">
                  {currencySymbol}{formatNumber(weekly)}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-white/5 border border-white/5">
                <div className="text-[11px] font-medium text-neutral-400">Yearly</div>
                <div className="text-base sm:text-lg font-bold text-white mt-0.5">
                  {currencySymbol}{formatNumber(yearly)}
                </div>
              </div>
            </div>

            {/* Perks Bullet List */}
            <ul className="space-y-2 text-xs text-neutral-300 pt-2 border-t border-white/10">
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 shrink-0" />
                <span>Direct upfront payouts with transparent platform rates.</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 shrink-0" />
                <span>Payments collected upfront before calls start.</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 shrink-0" />
                <span>Instant bank & UPI payouts via Razorpay.</span>
              </li>
            </ul>
          </div>

          {/* Action button inside card */}
          <div className="pt-6 mt-6 border-t border-white/10 relative z-10">
            <button
              type="button"
              onClick={onClaimClick}
              className="w-full flex items-center justify-center gap-2 py-3.5 px-6 rounded-2xl bg-white text-black hover:bg-neutral-100 font-bold text-sm transition-all cursor-pointer shadow-sm active:scale-[0.99]"
            >
              <span>Claim Handle & Start Earning</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <p className="text-[11px] text-center text-neutral-400 mt-2">
              Free forever to claim your handle. No credit card needed.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
