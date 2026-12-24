import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import Header from '../../components/Header';
import Footer from '../../components/Footer';

export const metadata: Metadata = {
  title: 'Compare Omegle Alternatives: Supertime vs OmeTV vs Emerald Chat',
  description:
    'Objective, side-by-side comparison of browser-based Omegle alternatives: Supertime (Free Supertalk), OmeTV, and Emerald Chat across downloads, matching format, moderation, and creator options.',
  alternates: {
    canonical: 'https://supertime.wtf/compare/omegle-alternatives',
  },
  openGraph: {
    title: 'Omegle Alternatives Comparison: Supertime vs OmeTV vs Emerald Chat',
    description:
      'Factual comparison of access methods, conversation timers, safety moderation, camera options, and pricing across Supertime, OmeTV, and Emerald Chat.',
    url: 'https://supertime.wtf/compare/omegle-alternatives',
    type: 'article',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'Compare Omegle Alternatives' }],
  },
};

const COMPARISON_ROWS = [
  {
    feature: 'Access & Downloads',
    supertime: '100% browser-based WebRTC (desktop & mobile; no APK/app download required)',
    ometv: 'Web browser plus dedicated Android & iOS mobile applications',
    emerald: 'Web browser and mobile web interface',
  },
  {
    feature: 'Conversation Format',
    supertime: 'Structured 30-second 1:1 live rounds with mutual +time extensions',
    ometv: 'Continuous instant 1:1 video matching with manual next-button skipping',
    emerald: 'Interest-tagged video, 1-on-1 text chat, and group chat rooms',
  },
  {
    feature: 'Account & Bot Controls',
    supertime: 'Clerk-verified account sign-in + explicit 18+ safety agreement before matching',
    ometv: 'Social login checks and automated/human moderation rules',
    emerald: 'Optional account registration paired with a community karma score system',
  },
  {
    feature: 'Camera & Audio Options',
    supertime: 'Browser video with swipeable monochrome/film lighting looks plus voice-only mode',
    ometv: 'Standard live webcam video and optional text overlay messages',
    emerald: 'Webcam video chat alongside text-first and shared interest matching',
  },
  {
    feature: 'Moderation & Exit Controls',
    supertime: 'Instant 1-tap skip/report controls and automatic 30s round boundaries',
    ometv: 'Fast swipe/skip navigation and ban moderation for rule violations',
    emerald: 'Karma filtering, report controls, and topic-based matching filters',
  },
  {
    feature: 'Creator Links & Paid 1:1 Calls',
    supertime: 'Includes optional supertime.wtf/[username] handles for paid 1:1 bookings (UPI/cards) & digital files',
    ometv: 'Focused strictly on spontaneous random matching',
    emerald: 'Focused on random chat, friend lists, and community text/video rooms',
  },
  {
    feature: 'Pricing',
    supertime: 'Free Supertalk matching & free handle claim; 80% creator payout on paid bookings; optional Pro passes',
    ometv: 'Free core video matching with optional in-app boosts/features',
    emerald: 'Free core matching with optional paid Emerald Gold tier',
  },
];

const FAQS = [
  {
    q: 'Which Omegle alternative works best without downloading an app?',
    a: 'Supertime (Free Supertalk) and Emerald Chat both work directly in a desktop or mobile browser without requiring a native app download. Supertime runs purely on browser-native WebRTC and adds 30-second deliberate round timers.',
  },
  {
    q: 'When should someone choose OmeTV or Emerald Chat vs Supertime?',
    a: 'OmeTV is well suited for people wanting huge global random traffic across dedicated Android/iOS apps. Emerald Chat fits people who enjoy hobby-tag rooms and text-first matching. Supertime (Free Supertalk) fits people who prefer calm 30-second browser rounds, verified profiles, cinema camera looks, or sharing a creator handle for paid 1:1 calls.',
  },
  {
    q: 'Are paid 1:1 calls on Supertime separate from Free Supertalk?',
    a: 'Yes. Free Supertalk on /supertalks is free for spontaneous 1:1 matching. Monetized 1:1 bookings happen on personal creator links (supertime.wtf/[username]) using UPI and card payments via Razorpay.',
  },
];

export default function CompareOmegleAlternativesPage() {
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQS.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a,
      },
    })),
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground font-sans antialiased transition-colors duration-300">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <Header />

      <main className="flex-1 w-full px-6 sm:px-8 md:px-12 py-14 md:py-20 max-w-5xl mx-auto space-y-14">
        <section className="space-y-5 max-w-3xl">
          <p className="text-xs font-mono uppercase tracking-[0.18em] text-muted">
            Honest Comparison Hub · Updated 2026
          </p>
          <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-foreground leading-[1.08]">
            Omegle Alternatives Compared: Supertime vs. OmeTV vs. Emerald Chat
          </h1>
          <p className="text-base sm:text-lg text-muted leading-relaxed">
            Each browser and video chat platform serves a slightly different conversation style. Below is a neutral, factual comparison of <span className="text-foreground font-medium">Supertime (Free Supertalk)</span>, <span className="text-foreground font-medium">OmeTV</span>, and <span className="text-foreground font-medium">Emerald Chat</span> so you can choose the format that matches how you like to talk.
          </p>
        </section>

        {/* Semantic Comparison Table */}
        <section className="space-y-4">
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground">
            Feature &amp; experience matrix
          </h2>
          <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-background/60">
                  <th scope="col" className="p-4 sm:p-5 font-semibold text-foreground min-w-[170px]">
                    Criteria
                  </th>
                  <th scope="col" className="p-4 sm:p-5 font-semibold text-foreground min-w-[230px]">
                    Supertime (Free Supertalk)
                  </th>
                  <th scope="col" className="p-4 sm:p-5 font-semibold text-foreground min-w-[210px]">
                    OmeTV
                  </th>
                  <th scope="col" className="p-4 sm:p-5 font-semibold text-foreground min-w-[210px]">
                    Emerald Chat
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature} className="align-top">
                    <th scope="row" className="p-4 sm:p-5 font-medium text-foreground bg-background/20">
                      {row.feature}
                    </th>
                    <td className="p-4 sm:p-5 text-foreground/90 leading-relaxed">{row.supertime}</td>
                    <td className="p-4 sm:p-5 text-muted leading-relaxed">{row.ometv}</td>
                    <td className="p-4 sm:p-5 text-muted leading-relaxed">{row.emerald}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Quick Fit Summary */}
        <section className="grid md:grid-cols-3 gap-6">
          <div className="rounded-2xl border border-border bg-surface p-6 space-y-2.5">
            <h3 className="text-base font-semibold text-foreground">Best if you choose Supertime</h3>
            <p className="text-sm text-muted leading-relaxed">
              Ideal when you want zero-download browser WebRTC, structured 30-second rounds with <span className="font-mono text-foreground">+time</span> extensions, verified accounts, monochrome cinema looks, or optional paid 1:1 creator handles.
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-surface p-6 space-y-2.5">
            <h3 className="text-base font-semibold text-foreground">Best if you choose OmeTV</h3>
            <p className="text-sm text-muted leading-relaxed">
              Ideal when you want a very large global pool of users on dedicated Android and iOS mobile apps for rapid random video matching.
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-surface p-6 space-y-2.5">
            <h3 className="text-base font-semibold text-foreground">Best if you choose Emerald Chat</h3>
            <p className="text-sm text-muted leading-relaxed">
              Ideal when you enjoy hobby/interest tags, karma filtering, and switching between group text chat and 1-on-1 conversations.
            </p>
          </div>
        </section>

        {/* Direct CTA Banner */}
        <section className="rounded-2xl border border-border bg-surface p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <h2 className="text-xl font-semibold text-foreground">
              Ready to try 30-second browser-based 1:1 calls?
            </h2>
            <p className="text-sm text-muted">
              Launch Free Supertalk directly in your browser or read the full guide first.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/supertalks"
              className="px-5 py-3 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center gap-2 hover:opacity-90 transition-opacity"
            >
              <span>Open Live Stage</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/supertalk"
              className="px-5 py-3 rounded-xl border border-border text-sm font-medium text-foreground hover:bg-background transition-colors"
            >
              Free Supertalk Guide
            </Link>
          </div>
        </section>

        {/* FAQs */}
        <section className="space-y-6 pt-6 border-t border-border">
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">
            Frequently asked questions
          </h2>
          <dl className="divide-y divide-border border-t border-b border-border">
            {FAQS.map((item) => (
              <div key={item.q} className="py-5 space-y-2">
                <dt className="text-base font-semibold text-foreground">{item.q}</dt>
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
