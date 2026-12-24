import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ShieldCheck, Video, Clock, CheckCircle2, Sparkles } from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';

export const metadata: Metadata = {
  title: 'Free Browser-Based 1:1 Random Video Chat — No Downloads Required | Free Supertalk',
  description:
    'Free Supertalk by Supertime (supertime.wtf) is a free, browser-based 1:1 random video chat platform using WebRTC with verified profiles, 30-second rounds, and zero app downloads.',
  alternates: {
    canonical: 'https://supertime.wtf/supertalk',
  },
  openGraph: {
    title: 'Free Browser-Based 1:1 Random Video Chat — Free Supertalk by Supertime',
    description:
      'Instant browser-native 1:1 random video chat over WebRTC with verified profiles, built-in moderation, 30-second rounds, and +time extensions.',
    url: 'https://supertime.wtf/supertalk',
    type: 'website',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'Free Supertalk by Supertime' }],
  },
};

const FAQS = [
  {
    q: 'Is Supertime free to use?',
    a: 'Yes. Free Supertalk is free for spontaneous 1:1 browser-based random video and voice chats, and claiming a personal supertime.wtf/[username] link costs nothing per month. Creators keep 80% on optional paid 1:1 bookings and digital products (20% flat platform fee only when earning), and optional Pro passes are available for extra queue priority.',
  },
  {
    q: 'Do I need to download an app?',
    a: 'No. Free Supertalk runs directly in modern desktop and mobile web browsers (Chrome, Safari, Edge) using peer-to-peer WebRTC. You never need to install an APK, desktop client, or browser extension.',
  },
  {
    q: 'How is Free Supertalk different from Omegle or OmeTV?',
    a: 'Free Supertalk combines spontaneous matching with Clerk-verified user profiles, an explicit 18+ safety rules gate, and a structured 30-second live round format where either person can tap +time mutually when a conversation clicks. Participants can also share verified Supertime handles for ongoing 1:1 sessions instead of exchanging private phone numbers.',
  },
  {
    q: 'Can I also host paid 1:1 calls on Supertime?',
    a: 'Yes. Alongside Free Supertalk, Supertime lets creators, mentors, developers, and indie artists claim a free supertime.wtf/username storefront to accept UPI and card payments via Razorpay for 1:1 calls and digital drops.',
  },
];

export default function SupertalkLandingPage() {
  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'SoftwareApplication',
        name: 'Free Supertalk by Supertime',
        applicationCategory: 'CommunicationApplication',
        operatingSystem: 'Web Browser (Desktop & Mobile)',
        url: 'https://supertime.wtf/supertalk',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
        description:
          'Free, browser-based 1:1 random video chat platform powered by WebRTC with verified profiles, anti-bot moderation, 30-second rounds, and +time extensions.',
      },
      {
        '@type': 'FAQPage',
        mainEntity: FAQS.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.a,
          },
        })),
      },
    ],
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground font-sans antialiased transition-colors duration-300">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <Header />

      <main className="flex-1 w-full px-6 sm:px-8 md:px-12 py-14 md:py-20 max-w-4xl mx-auto space-y-16">
        {/* Hero + GEO Definition Block */}
        <section className="space-y-6">
          <p className="text-xs font-mono uppercase tracking-[0.18em] text-muted">
            Free Supertalk · Browser-Native WebRTC
          </p>
          <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-foreground leading-[1.08]">
            Free Browser-Based 1:1 Random Video Chat — No Downloads Required
          </h1>
          <p className="text-base sm:text-lg text-muted leading-relaxed">
            Free Supertalk by Supertime (<span className="text-foreground font-medium">supertime.wtf</span>) is a free, browser-based 1:1 random video chat platform that connects people instantly using WebRTC. Unlike traditional random chat roulettes, Supertime requires no app downloads and combines spontaneous stranger matching with verified profiles, built-in moderation, and optional creator sessions.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href="/supertalks"
              className="px-5 py-3 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center gap-2 hover:opacity-90 transition-opacity"
            >
              <span>Launch Free Supertalk</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/"
              className="px-5 py-3 rounded-xl border border-border bg-surface text-foreground text-sm font-medium hover:border-foreground/30 transition-colors"
            >
              Claim Your Link
            </Link>
          </div>
        </section>

        {/* How Free Supertalk Works */}
        <section className="space-y-6 pt-10 border-t border-border">
          <div className="space-y-2">
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
              How Free Supertalk works in 3 simple steps
            </h2>
            <p className="text-sm sm:text-base text-muted">
              Built to solve time entanglement so spontaneous 1:1 company starts smoothly in seconds.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            <div className="rounded-2xl border border-border bg-surface p-6 space-y-3">
              <div className="w-9 h-9 rounded-full bg-foreground text-background flex items-center justify-center">
                <Video className="w-4 h-4" />
              </div>
              <p className="text-xs font-mono uppercase tracking-wider text-muted">Step 01</p>
              <h3 className="text-lg font-semibold text-foreground">Open in any browser</h3>
              <p className="text-sm text-muted leading-relaxed">
                Visit <span className="font-mono text-foreground">/supertalks</span> on mobile or desktop. Choose your camera, microphone, monochrome cinema filter, or voice-only mode without installing an app.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-surface p-6 space-y-3">
              <div className="w-9 h-9 rounded-full bg-foreground text-background flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <p className="text-xs font-mono uppercase tracking-wider text-muted">Step 02</p>
              <h3 className="text-lg font-semibold text-foreground">Verify 18+ safety &amp; sign in</h3>
              <p className="text-sm text-muted leading-relaxed">
                Account sign-in and an explicit 18+ safety rules confirmation keep matching accountable and filter out anonymous bot scripts.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-surface p-6 space-y-3">
              <div className="w-9 h-9 rounded-full bg-foreground text-background flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
              <p className="text-xs font-mono uppercase tracking-wider text-muted">Step 03</p>
              <h3 className="text-lg font-semibold text-foreground">30s round + mutual +time</h3>
              <p className="text-sm text-muted leading-relaxed">
                Every WebRTC session opens with a clear 30-second timer. Tap <span className="font-mono text-foreground">+time</span> together when the conversation clicks, or skip respectfully anytime.
              </p>
            </div>
          </div>
        </section>

        {/* Safety & Anti-Bot Moderation */}
        <section className="space-y-6 pt-10 border-t border-border">
          <div className="space-y-2">
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
              Safety &amp; anti-bot moderation built into every session
            </h2>
            <p className="text-sm sm:text-base text-muted leading-relaxed">
              Spontaneous conversation feels relaxed only when both sides know basic guardrails are active.
            </p>
          </div>

          <ul className="grid sm:grid-cols-2 gap-4">
            <li className="rounded-xl border border-border bg-surface p-5 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-foreground shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-foreground">Verified profile layer</h3>
                <p className="text-sm text-muted">Clerk authentication discourages throwaway spam accounts while preserving calm conversation rooms.</p>
              </div>
            </li>
            <li className="rounded-xl border border-border bg-surface p-5 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-foreground shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-foreground">Zero third-party APK installs</h3>
                <p className="text-sm text-muted">Permissions stay strictly inside your browser&apos;s built-in WebRTC camera and mic prompt.</p>
              </div>
            </li>
            <li className="rounded-xl border border-border bg-surface p-5 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-foreground shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-foreground">18+ gate &amp; 1-tap skip/report</h3>
                <p className="text-sm text-muted">Every participant confirms 18+ rules before joining, with instant exit and moderation reporting inside every round.</p>
              </div>
            </li>
            <li className="rounded-xl border border-border bg-surface p-5 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-foreground shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-foreground">Cinema looks &amp; voice mode</h3>
                <p className="text-sm text-muted">Swipe into curated monochrome looks or audio-reactive voice mode if you are joining from a dim room.</p>
              </div>
            </li>
          </ul>
        </section>

        {/* Second Intent Bridge: Monetized 1:1 Creator Sessions */}
        <section className="rounded-2xl border border-border bg-surface p-8 space-y-4">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.16em] text-muted">
            <Sparkles className="w-4 h-4" />
            <span>Creator Handles &amp; Paid 1:1 Sessions</span>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">
            From spontaneous 30s sparks to paid 1:1 creator calls
          </h2>
          <p className="text-sm sm:text-base text-muted leading-relaxed">
            Supertime also powers direct personal booking links (<span className="font-mono text-foreground">supertime.wtf/yourname</span>) for designers, coders, mentors, and artists. Claiming a link is free with zero monthly fee, supports UPI and cards via Razorpay (INR &amp; USD), and pays creators 80% on every paid call or digital file sold.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/explore"
              className="text-sm font-medium text-foreground underline underline-offset-4 hover:opacity-80"
            >
              Explore active creators
            </Link>
            <span className="text-muted">·</span>
            <Link
              href="/pricing"
              className="text-sm font-medium text-foreground underline underline-offset-4 hover:opacity-80"
            >
              View pricing &amp; creator payout
            </Link>
            <span className="text-muted">·</span>
            <Link
              href="/omegle-alternative"
              className="text-sm font-medium text-foreground underline underline-offset-4 hover:opacity-80"
            >
              Read Omegle alternative overview
            </Link>
          </div>
        </section>

        {/* Visible FAQ Section */}
        <section className="space-y-6 pt-6 border-t border-border">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
            Frequently asked questions
          </h2>
          <dl className="divide-y divide-border border-t border-b border-border">
            {FAQS.map((item) => (
              <div key={item.q} className="py-6 space-y-2">
                <dt className="text-base sm:text-lg font-semibold text-foreground">{item.q}</dt>
                <dd className="text-sm sm:text-base text-muted leading-relaxed">{item.a}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <Footer />
    </div>
  );
}
