'use client';

import React from 'react';
import { Globe, DollarSign, Share2, Zap, CheckCircle2, XCircle, ArrowRight } from 'lucide-react';

interface HowItWorksProps {
  onClaimClick?: () => void;
}

export default function HowItWorks({ onClaimClick }: HowItWorksProps) {
  const steps = [
    {
      number: '01',
      title: 'Claim Your Link',
      handle: 'supertime.wtf/yourname',
      badge: '10-Sec Setup',
      icon: Globe,
      description: 'Reserve your personal handle in seconds. It acts as your live video stage, booking portal, and digital presence all in one single URL.',
      color: 'from-blue-500/20 to-cyan-500/10 text-cyan-500'
    },
    {
      number: '02',
      title: 'Set Your Rates',
      handle: 'Choose per-minute or per-call',
      badge: '100% Autonomy',
      icon: DollarSign,
      description: 'You decide how much your time is worth. Charge ₹50/min, ₹1,000/call, or accept instant calls when you flip your live switch.',
      color: 'from-emerald-500/20 to-teal-500/10 text-emerald-500'
    },
    {
      number: '03',
      title: 'Drop It in Your Bio',
      handle: 'Instagram · X · YouTube · LinkedIn',
      badge: 'One Link Everywhere',
      icon: Share2,
      description: 'Replace messy link-in-bio trees, separate scheduling links, and manual invoices. One link handles identity, booking, and payment.',
      color: 'from-purple-500/20 to-pink-500/10 text-purple-400'
    },
    {
      number: '04',
      title: 'Talk Live & Get Paid',
      handle: 'Direct in-browser HD calls',
      badge: 'Instant Payouts',
      icon: Zap,
      description: 'No Zoom links or app downloads required. When a client books, payment is collected upfront and credited directly to your bank account.',
      color: 'from-amber-500/20 to-orange-500/10 text-amber-500'
    }
  ];

  const comparisons = [
    {
      feature: 'Setup & Friction',
      oldWay: '4 separate apps (Calendly + Zoom + PayPal + Linktree)',
      supertimeWay: '1 single link (supertime.wtf/you) does everything'
    },
    {
      feature: 'Payment Collection',
      oldWay: 'Chasing unpaid invoices, manual bank details, delayed wires',
      supertimeWay: 'Paid upfront via UPI & Cards before the call begins'
    },
    {
      feature: 'Call Experience',
      oldWay: 'Downloading desktop Zoom apps, expired passwords & link chaos',
      supertimeWay: 'Instant live call in your browser with 1 click'
    },
    {
      feature: 'Platform Take Rate',
      oldWay: '15% to 30% platform cuts + high agency overhead',
      supertimeWay: 'Direct artist monetization with instant wallet withdrawal'
    }
  ];

  return (
    <div className="w-full max-w-5xl mx-auto space-y-16">
      {/* Section Header */}
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
          How it works
        </h2>
        <p className="text-sm sm:text-base text-muted leading-relaxed">
          Set your rates, share your link, and get paid upfront for your time.
        </p>
      </div>

      {/* 4-Step Grid */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {steps.map((step, idx) => {
          const Icon = step.icon;
          return (
            <div
              key={idx}
              className="p-5 sm:p-6 rounded-3xl bg-surface border border-border shadow-xs hover:border-foreground/30 transition-all flex flex-col justify-between group relative overflow-hidden"
            >
              {/* Subtle gradient corner */}
              <div className={`absolute top-0 right-0 w-24 h-24 bg-gradient-to-br ${step.color} rounded-bl-full blur-xl pointer-events-none opacity-40 group-hover:opacity-70 transition-opacity`} />

              <div className="space-y-4 relative z-10">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-muted/60 tracking-wider font-mono">
                    {step.number}
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-background border border-border text-foreground">
                    {step.badge}
                  </span>
                </div>

                <div className="w-10 h-10 rounded-2xl bg-background border border-border flex items-center justify-center text-foreground shadow-2xs">
                  <Icon className="w-5 h-5" />
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-base font-bold text-foreground tracking-tight">
                    {step.title}
                  </h3>
                  <div className="text-[11px] font-mono font-medium text-emerald-600 dark:text-emerald-400">
                    {step.handle}
                  </div>
                  <p className="text-xs text-muted leading-relaxed pt-1">
                    {step.description}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Comparison: The Old Way vs The Supertime Way */}
      <div className="rounded-3xl bg-surface border border-border p-6 sm:p-8 md:p-10 shadow-xs space-y-6">
        <div className="text-center max-w-lg mx-auto space-y-2">
          <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            Why Artists Are Switching to Supertime
          </h3>
          <p className="text-xs sm:text-sm text-muted">
            The traditional artist tech stack is fragmented and broken. Here is how Supertime fixes it.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[550px]">
            <thead>
              <tr className="border-b border-border/80 text-xs font-semibold text-muted uppercase tracking-wider">
                <th className="py-3 px-4 w-1/4">Workflow</th>
                <th className="py-3 px-4 w-5/12 text-red-500/90 dark:text-red-400">The Old Broken Way</th>
                <th className="py-3 px-4 w-5/12 text-emerald-600 dark:text-emerald-400 font-bold">The Supertime Way</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50 text-xs">
              {comparisons.map((row, i) => (
                <tr key={i} className="hover:bg-background/40 transition-colors">
                  <td className="py-3.5 px-4 font-semibold text-foreground">
                    {row.feature}
                  </td>
                  <td className="py-3.5 px-4 text-muted flex items-start gap-2">
                    <XCircle className="w-4 h-4 text-red-500/70 shrink-0 mt-0.5" />
                    <span>{row.oldWay}</span>
                  </td>
                  <td className="py-3.5 px-4 text-foreground font-medium">
                    <div className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{row.supertimeWay}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* CTA banner below table */}
        <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-border/60">
          <p className="text-xs text-muted text-center sm:text-left">
            Ready to monetize your time without the tool bloat?
          </p>
          <button
            type="button"
            onClick={onClaimClick}
            className="inline-flex items-center gap-2 py-2.5 px-5 rounded-xl bg-foreground text-background text-xs font-bold hover:opacity-90 transition-all cursor-pointer shadow-xs shrink-0"
          >
            <span>Claim Your Username</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
