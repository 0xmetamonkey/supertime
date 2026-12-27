'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  Check,
  FileCheck2,
  Globe,
  Layers,
  Lock,
  Radio,
  ShieldCheck,
  Video,
} from 'lucide-react';

const CAPABILITIES = [
  {
    icon: Video,
    title: 'Consent-Gated Video & Audio Capture',
    desc: 'Every call can require explicit two-party recording consent before local or cloud capture begins. Clean, watermark-free exports with dual-stream audio mixing.',
  },
  {
    icon: Globe,
    title: 'Zero-Download Browser Rooms',
    desc: 'Clients, candidates, and stakeholders join via a clean supertime.wtf/team link in Chrome or Safari—no desktop apps, plugins, or calendar friction.',
  },
  {
    icon: FileCheck2,
    title: 'Live Collaborative Capture (TalkTime)',
    desc: 'Pair 1:1 browser video/voice with our real-time Shared OmniPad so interviews, onboarding reviews, and board check-ins end with structured takeaways.',
  },
  {
    icon: Layers,
    title: 'Managed Seats, Governance & Priority',
    desc: 'Unlimited call and broadcast allowances, custom monochrome or hex brand accents, Top-of-Queue routing, and centralized team plan management.',
  },
];

const USE_CASES = [
  {
    tag: 'Client Advisory',
    title: 'Consulting, Legal & Expert Networks',
    detail:
      'Let partners publish verified booking handles, run timed 1:1 sessions, collect UPI/card fees or waive them per workspace, and capture consent-verified call records.',
  },
  {
    tag: 'Customer & Sales Capture',
    title: 'Discovery Calls, Onboarding & Success',
    detail:
      'Replace fragmented Zoom links + third-party recording bots. Native browser calls handle video cleanly, mix both audio tracks, and keep compliance simple.',
  },
  {
    tag: 'Media & Research',
    title: 'Podcasts, User Interviews & Recruiting',
    detail:
      'Record studio-ready solo takes or 1:1 remote interviews directly in the browser with live film presets, mic/speaker routing, and instant archive downloads.',
  },
];

const ENTERPRISE_SPECS = [
  'Unlimited call & broadcast minutes across provisioned seats',
  'Watermark-free dual-stream video & audio capture',
  'Two-party interactive recording consent workflow',
  'Unlimited digital products, storefront offers & TalkTime pads',
  'Top-of-Queue Supertalks priority & verified VIP ring',
  'Custom organization accent color across public team handles',
  'Central admin provisioning & live platform telemetry',
];

export default function EnterpriseClient() {
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [teamSize, setTeamSize] = useState('5-25 seats');
  const [useCase, setUseCase] = useState('Capture & Client Advisory');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/enterprise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          company,
          email,
          teamSize,
          useCase,
          notes,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Could not submit request.');
      }
      setSubmitted(true);
      setName('');
      setCompany('');
      setEmail('');
      setNotes('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex-1 w-full">
      {/* Hero */}
      <section className="max-w-5xl mx-auto px-5 sm:px-8 pt-16 pb-14 sm:pt-24 sm:pb-20">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface border border-border text-[11px] font-semibold uppercase tracking-[0.08em] text-muted mb-6">
          <Building2 className="w-3.5 h-3.5 text-foreground" />
          <span>Supertime Enterprise</span>
        </div>

        <h1 className="text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-foreground max-w-4xl leading-[1.06]">
          Manage and capture every live team conversation in the browser.
        </h1>

        <p className="mt-5 text-base sm:text-lg text-muted max-w-2xl leading-relaxed">
          Supertime Enterprise gives companies one monochrome workspace to host instant 1:1 client calls, capture consent-verified video and audio without bots or downloads, and manage team seats cleanly.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <a
            href="#pilot"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-foreground text-background text-sm font-semibold hover:opacity-90 transition-opacity"
          >
            <span>Request a Pilot</span>
            <ArrowRight className="w-4 h-4" />
          </a>
          <Link
            href="/pricing"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-surface border border-border text-sm font-semibold text-foreground hover:border-foreground/40 transition-colors"
          >
            Compare All Tiers
          </Link>
        </div>

        {/* High-signal summary bar */}
        <div className="mt-12 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Call Capture', value: 'Consent-First' },
            { label: 'Video Exports', value: 'No Watermark' },
            { label: 'Deployment', value: 'Zero Download' },
            { label: 'Allowances', value: 'Unlimited' },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl bg-surface border border-border p-4 text-left"
            >
              <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                {stat.label}
              </div>
              <div className="mt-1 text-base sm:text-lg font-bold text-foreground">
                {stat.value}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Core Capabilities */}
      <section className="border-t border-border/60 bg-surface/40">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 py-14 sm:py-20">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Built for organizations that live in 1:1 conversations
            </h2>
            <p className="mt-2 text-sm text-muted">
              No heavy calendar middleware or awkward third-party recorder bots joining your meetings. Just fast browser rooms, consent-verified capture, and clean governance.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            {CAPABILITIES.map((cap) => (
              <div
                key={cap.title}
                className="rounded-2xl bg-surface border border-border p-6 flex flex-col gap-3"
              >
                <div className="w-9 h-9 rounded-xl bg-background border border-border flex items-center justify-center">
                  <cap.icon className="w-4 h-4 text-foreground" />
                </div>
                <h3 className="text-base font-semibold text-foreground">{cap.title}</h3>
                <p className="text-xs sm:text-sm text-muted leading-relaxed">{cap.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Corporate Use Cases */}
      <section className="border-t border-border/60">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 py-14 sm:py-20">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              How companies run on Supertime
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            {USE_CASES.map((item) => (
              <div
                key={item.title}
                className="rounded-2xl bg-surface border border-border p-6 space-y-2.5"
              >
                <span className="inline-block text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-background border border-border text-muted">
                  {item.tag}
                </span>
                <h3 className="text-base font-semibold text-foreground">{item.title}</h3>
                <p className="text-xs sm:text-sm text-muted leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* What's Included + Pilot Request Form */}
      <section id="pilot" className="border-t border-border/60 bg-surface/40">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 py-14 sm:py-20 grid lg:grid-cols-2 gap-8 items-start">
          {/* Included */}
          <div className="space-y-5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted">
              <ShieldCheck className="w-4 h-4 text-foreground" />
              <span>Enterprise Plan Specs</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Custom seats, unlimited capture, direct onboarding.
            </h2>
            <p className="text-sm text-muted leading-relaxed">
              While individual creators self-serve on Free, Pro, and Pro Plus, Enterprise accounts are provisioned directly for teams that need unlimited quotas, centralized billing, and tailored onboarding.
            </p>

            <ul className="space-y-2.5 pt-2">
              {ENTERPRISE_SPECS.map((spec) => (
                <li key={spec} className="flex items-start gap-2.5 text-sm text-foreground">
                  <span className="mt-0.5 w-4 h-4 rounded-full bg-foreground text-background flex items-center justify-center shrink-0">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                  <span>{spec}</span>
                </li>
              ))}
            </ul>

            <div className="pt-2 flex items-center gap-4 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                Consent-locked capture
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5" />
                Live Video + TalkTime
              </span>
            </div>
          </div>

          {/* Pilot Form */}
          <div className="rounded-2xl bg-surface border border-border p-6 sm:p-8 shadow-sm">
            {submitted ? (
              <div className="py-8 text-center space-y-3">
                <div className="w-11 h-11 rounded-full bg-foreground text-background flex items-center justify-center mx-auto">
                  <Check className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold text-foreground">Pilot request received</h3>
                <p className="text-xs sm:text-sm text-muted max-w-sm mx-auto">
                  Thanks for reaching out. We logged your team details and will follow up at your work email shortly.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="mt-2 px-4 py-2 rounded-full border border-border text-xs font-semibold text-foreground hover:bg-background transition-colors cursor-pointer"
                >
                  Submit another inquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <h3 className="text-lg font-bold text-foreground">Request Enterprise Access</h3>
                  <p className="text-xs text-muted mt-0.5">
                    Tell us about your team and capture workflow—we respond within 24 hours.
                  </p>
                </div>

                {error && (
                  <div className="px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-500">
                    {error}
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-muted mb-1">
                      Your Name
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Aarav Mehta"
                      className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm text-foreground outline-none focus:border-foreground"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-muted mb-1">
                      Company
                    </label>
                    <input
                      type="text"
                      required
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      placeholder="Acme Labs"
                      className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm text-foreground outline-none focus:border-foreground"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-muted mb-1">
                    Work Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm text-foreground outline-none focus:border-foreground"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-muted mb-1">
                      Team Size
                    </label>
                    <select
                      value={teamSize}
                      onChange={(e) => setTeamSize(e.target.value)}
                      className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm text-foreground outline-none focus:border-foreground"
                    >
                      <option value="5-25 seats">5–25 seats</option>
                      <option value="25-100 seats">25–100 seats</option>
                      <option value="100+ seats">100+ seats</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-muted mb-1">
                      Primary Workflow
                    </label>
                    <select
                      value={useCase}
                      onChange={(e) => setUseCase(e.target.value)}
                      className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm text-foreground outline-none focus:border-foreground"
                    >
                      <option value="Capture & Client Advisory">Capture &amp; Client Advisory</option>
                      <option value="Sales & Customer Onboarding">Sales &amp; Customer Onboarding</option>
                      <option value="Podcast & Media Production">Podcast &amp; Media Production</option>
                      <option value="User Research & Recruiting">User Research &amp; Recruiting</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-muted mb-1">
                    Notes (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Custom domain, SSO, retention rules, or recording requirements..."
                    className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm text-foreground outline-none focus:border-foreground resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl bg-foreground text-background text-sm font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
                >
                  {submitting ? 'Sending request...' : 'Request Enterprise Pilot'}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
