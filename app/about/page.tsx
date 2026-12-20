'use client';

import React from 'react';
import Link from 'next/link';
import { Heart, Shield, Globe, ArrowUpRight, Radio } from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import LaughsAvatar from '../components/LaughsAvatar';

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-background text-foreground font-sans selection:bg-foreground selection:text-background antialiased transition-colors duration-300">
      {/* Top Header Navigation */}
      <Header />

      {/* Main Content Area */}
      <main className="w-full px-6 sm:px-8 md:px-12 py-16 md:py-24 max-w-4xl mx-auto space-y-16">
        {/* Intro Manifesto */}
        <div className="space-y-6">
          <h1 className="text-4xl sm:text-5xl md:text-7xl font-semibold tracking-tight text-foreground leading-[1.05]">
            Our thoughts on time &amp; presence.
          </h1>
          <p className="text-xl md:text-2xl text-muted leading-relaxed font-normal pt-2">
            We love every human, every app, and even AI—everyone is building something meaningful. Our mission is simple: solve <span className="text-foreground font-medium">time entanglement</span>, so sharing focus, value, and true human connection feels effortless.
          </p>
        </div>

        {/* The Core Values Grid */}
        <div className="grid md:grid-cols-2 gap-12 pt-8 border-t border-border">
          <div className="space-y-4">
            <div className="w-10 h-10 rounded-full bg-foreground flex items-center justify-center text-background">
              <Heart className="w-5 h-5" />
            </div>
            <h3 className="text-xl font-semibold text-foreground">1. Human over algorithmic feeds</h3>
            <p className="text-muted text-base leading-relaxed">
              We do not use algorithms to maximize your screen time. There is no endless feed to scroll through, no vanity metrics, and no noise. Just real, intentional interactions when you choose to connect.
            </p>
          </div>

          <div className="space-y-4">
            <div className="w-10 h-10 rounded-full bg-foreground flex items-center justify-center text-background">
              <Shield className="w-5 h-5" />
            </div>
            <h3 className="text-xl font-semibold text-foreground">2. Mutual respect for time</h3>
            <p className="text-muted text-base leading-relaxed">
              We believe an artist&apos;s time is valuable. By offering structured, paid micro-consultations and 30-second live Supertalks, we foster conversations where both sides are fully present and respectful of the exchange.
            </p>
          </div>

          <div className="space-y-4">
            <div className="w-10 h-10 rounded-full bg-foreground flex items-center justify-center text-background">
              <Globe className="w-5 h-5" />
            </div>
            <h3 className="text-xl font-semibold text-foreground">3. Built in the open</h3>
            <p className="text-muted text-base leading-relaxed">
              We are building Supertime for the long term. This means being completely transparent about our business model, sharing our engineering challenges, and maintaining a public roadmap and live treasury visible to anyone.
            </p>
          </div>

          <div className="space-y-4">
            <div className="w-10 h-10 rounded-full bg-foreground flex items-center justify-center text-background">
              <span className="font-bold text-sm">₹</span>
            </div>
            <h3 className="text-xl font-semibold text-foreground">4. Zero-friction compensation</h3>
            <p className="text-muted text-base leading-relaxed">
              Whether you are a musician, an engineer, or an indie thinker, getting paid for your presence should be instant and seamless. We handle the heavy lifting so you can focus on the conversation and your art.
            </p>
          </div>
        </div>

        {/* Founder & Crew Section */}
        <section className="pt-12 border-t border-border space-y-8">
          <div className="space-y-3">
            <p className="text-xs font-mono uppercase tracking-[0.18em] text-muted">
              The Founder &amp; Crew
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
              &ldquo;Nothing belongs to us. We only pass things through.&rdquo;
            </h2>
            <p className="text-muted text-base leading-relaxed">
              Supertime was started by <strong className="text-foreground font-medium">Aman Arora</strong> (<Link href="/aman" className="underline underline-offset-4 hover:text-foreground transition-colors">@aman</Link> / <span className="font-mono text-sm">0xmetamonkey</span>) — an artist, musician, and builder obsessed with a simple idea: <em>Samay ka Mahatva</em>. Gold, real estate, and paper money fluctuate, and you can even mine more Bitcoin tomorrow — but you can never mine another yesterday. We only own a handful of moments, and those moments are worth sharing directly with other humans.
            </p>
            <p className="text-muted text-base leading-relaxed">
              Instead of raising bloated rounds to build another loud Silicon Valley feed, Aman builds Supertime in the open alongside co-founder <Link href="/awwwtistic" className="underline underline-offset-4 hover:text-foreground transition-colors text-foreground font-medium">Hariraman (@awwwtistic)</Link>, core builder and artist <Link href="/ayin" className="underline underline-offset-4 hover:text-foreground transition-colors text-foreground font-medium">Ayin (@ayin)</Link>, intern and bug hunter <Link href="/madhuuuuu32" className="underline underline-offset-4 hover:text-foreground transition-colors text-foreground font-medium">Madhu (@madhuuuuu32)</Link>, and Aman&apos;s father — who tests every call flow on a real phone so nothing ships if it feels confusing.
            </p>
          </div>

          {/* Direct Founder Room CTA */}
          <div className="bg-surface border border-border rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-muted">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Speak directly with Aman</span>
              </div>
              <h3 className="text-lg font-semibold text-foreground">
                Skip email ping-pong. Meet in 30 seconds.
              </h3>
              <p className="text-sm text-muted max-w-xl leading-relaxed">
                Have feedback, want to jam, or exploring backing Supertime? Jump straight into my Supertime room instead of booking a 30-minute calendar slot.
              </p>
            </div>
            <Link
              href="/aman"
              className="btn btn-primary shrink-0 rounded-xl px-5 py-3 text-sm font-medium inline-flex items-center gap-2"
            >
              <Radio className="w-4 h-4 text-emerald-500" />
              <span>supertime.wtf/aman</span>
              <ArrowUpRight className="w-4 h-4" />
            </Link>
          </div>
        </section>

        {/* Transparent Way of Working & Support */}
        <section className="pt-12 border-t border-border space-y-8">
          <div className="space-y-3">
            <p className="text-xs font-mono uppercase tracking-[0.18em] text-muted">
              Transparency &amp; Support
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
              How we work — and how you can support us.
            </h2>
            <p className="text-muted text-base leading-relaxed">
              We don&apos;t hide behind growth vanity metrics or hidden fees. Our code is public on GitHub, our product milestones live on our <Link href="/roadmap" className="underline underline-offset-4 hover:text-foreground transition-colors text-foreground">public roadmap</Link>, our platform pricing is a flat 20% fee (creators keep 80% — no monthly rent required), and our on-chain treasury on <Link href="/protocol" className="underline underline-offset-4 hover:text-foreground transition-colors text-foreground">/protocol</Link> reads live burn, runway, and inflows directly from Bitcoin, Base, Ethereum, and Solana.
            </p>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="bg-surface border border-border rounded-2xl p-6 space-y-2">
              <p className="text-xs font-mono uppercase tracking-wider text-muted">01 · Use It</p>
              <h3 className="text-base font-semibold text-foreground">Claim your room</h3>
              <p className="text-sm text-muted leading-relaxed">
                Make a profile, host a 30-second Supertalk, or put your <span className="font-mono">supertime.wtf/&lt;you&gt;</span> link in your bio. Real humans using the space is our oxygen.
              </p>
            </div>

            <div className="bg-surface border border-border rounded-2xl p-6 space-y-2">
              <p className="text-xs font-mono uppercase tracking-wider text-muted">02 · Back the Crew</p>
              <h3 className="text-base font-semibold text-foreground">Fund the infrastructure</h3>
              <p className="text-sm text-muted leading-relaxed">
                Support the Sovereign Treasury on <span className="font-mono">/protocol</span> (BTC, ETH/USDC on Base, SOL, or Superfluid streams) or join Aman&apos;s Believer Circle on <span className="font-mono">/aman</span>.
              </p>
            </div>

            <div className="bg-surface border border-border rounded-2xl p-6 space-y-2">
              <p className="text-xs font-mono uppercase tracking-wider text-muted">03 · Invest / Partner</p>
              <h3 className="text-base font-semibold text-foreground">Zero wasted time</h3>
              <p className="text-sm text-muted leading-relaxed">
                Angels and funds who get the time &amp; space thesis can reach us directly at <a href="mailto:hi@supertime.wtf" className="underline underline-offset-4 text-foreground">hi@supertime.wtf</a> or live on <span className="font-mono">/aman</span>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/protocol"
              className="btn btn-primary rounded-xl px-6 py-3 text-sm font-medium inline-flex items-center gap-2"
            >
              <Heart className="w-4 h-4" />
              <span>Support Supertime</span>
              <ArrowUpRight className="w-4 h-4" />
            </Link>
            <Link
              href="/aman"
              className="btn bg-surface border border-border text-foreground rounded-xl px-6 py-3 text-sm font-medium inline-flex items-center gap-2"
            >
              <span>Talk to Aman (/aman)</span>
              <ArrowUpRight className="w-4 h-4" />
            </Link>
            <a
              href="mailto:hi@supertime.wtf?subject=Supporting%20Supertime"
              className="btn bg-surface border border-border text-foreground rounded-xl px-6 py-3 text-sm font-medium inline-flex items-center gap-2"
            >
              <span>hi@supertime.wtf</span>
            </a>
          </div>
        </section>

        {/* Narrative / Letter Block */}
        <div className="bg-surface border border-border rounded-2xl p-8 md:p-12 space-y-6 shadow-sm">
          <h4 className="font-semibold text-lg text-foreground">Why &ldquo;supertime.wtf&rdquo;? — Solving Time Entanglement</h4>
          <p className="text-muted text-base leading-relaxed">
            Sometimes two people genuinely want to connect—for 30 seconds or an uninterrupted hour—yet their timing gets tangled across messages, calendars, and busy schedules. Supertime isn&apos;t here to fight anyone or any platform. It is simply our quiet sandbox to untangle human time: a direct space where you can meet live in 30 seconds, book focused conversations, and build relationships that last.
          </p>
          <div className="pt-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
              <LaughsAvatar
                seed="supertime-team"
                alt="Supertime Team"
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">Built with intent</p>
              <p className="text-xs text-muted">Aman Arora &amp; the Supertime Crew</p>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <Footer />
    </div>
  );
}
