import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Globe, Lock, Users, Clock } from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';

export const metadata: Metadata = {
  title: 'Omegle Alternative — Safe Browser 1:1 Video Chat | Supertime (Free Supertalk)',
  description:
    'Looking for a safe Omegle alternative in 2026? Supertime (Free Supertalk) offers zero-download WebRTC 1:1 random video chat, 30-second rounds, verified profiles, and creator links.',
  alternates: {
    canonical: 'https://supertime.wtf/omegle-alternative',
  },
  openGraph: {
    title: 'Omegle Alternative — Free Browser 1:1 Video Chat by Supertime',
    description:
      'Browser-first Omegle alternative with zero app downloads, verified accounts, 30-second rounds, +time extensions, and optional paid 1:1 creator rooms.',
    url: 'https://supertime.wtf/omegle-alternative',
    type: 'website',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'Supertime Omegle Alternative' }],
  },
};

const FAQS = [
  {
    q: 'What is the safest browser-based Omegle alternative without downloading an app?',
    a: 'Free Supertalk on Supertime (supertime.wtf/supertalks) runs directly inside Chrome, Safari, and Edge over WebRTC with zero APK or desktop downloads, paired with verified Clerk profiles and 18+ safety confirmations.',
  },
  {
    q: 'Does Free Supertalk work in India on Jio and Airtel connections?',
    a: 'Yes. Because Supertime runs natively in mobile and desktop browsers over peer-to-peer WebRTC without external plugins, it loads smoothly across Indian mobile networks and Wi-Fi.',
  },
  {
    q: 'Why does Free Supertalk start conversations at 30 seconds?',
    a: 'A clear 30-second frame solves time entanglement in spontaneous calls: neither person has to wonder when or how to leave if the mood differs, and either side can tap +time together when they want to keep talking.',
  },
];

export default function OmegleAlternativePage() {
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

      <main className="flex-1 w-full px-6 sm:px-8 md:px-12 py-14 md:py-20 max-w-4xl mx-auto space-y-14">
        <section className="space-y-6">
          <p className="text-xs font-mono uppercase tracking-[0.18em] text-muted">
            Omegle Alternative · Browser-First 1:1 Video
          </p>
          <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-foreground leading-[1.08]">
            A calmer Omegle alternative built for real 1-on-1 conversations
          </h1>
          <p className="text-base sm:text-lg text-muted leading-relaxed">
            Supertime (<span className="text-foreground font-medium">supertime.wtf</span>) offers <span className="text-foreground font-medium">Free Supertalk</span>, a zero-download browser-based Omegle alternative powered by WebRTC. Every 1:1 call pairs account verification and built-in moderation with calm 30-second rounds and mutual <span className="font-mono text-foreground">+time</span> extensions—plus personal creator handles when you want to book ongoing sessions.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href="/supertalks"
              className="px-5 py-3 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center gap-2 hover:opacity-90 transition-opacity"
            >
              <span>Try Free Supertalk Live</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/supertalk"
              className="px-5 py-3 rounded-xl border border-border bg-surface text-foreground text-sm font-medium hover:border-foreground/30 transition-colors"
            >
              Read Free Supertalk Guide
            </Link>
          </div>
        </section>

        <section className="grid sm:grid-cols-2 gap-6 pt-10 border-t border-border">
          <div className="rounded-2xl border border-border bg-surface p-6 space-y-2.5">
            <Globe className="w-5 h-5 text-foreground" />
            <h2 className="text-lg font-semibold text-foreground">Zero-download browser WebRTC</h2>
            <p className="text-sm text-muted leading-relaxed">
              Launch from Chrome, Safari, or Edge on mobile and desktop without third-party APKs or software installers.
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-6 space-y-2.5">
            <Clock className="w-5 h-5 text-foreground" />
            <h2 className="text-lg font-semibold text-foreground">30-second rhythm + +time</h2>
            <p className="text-sm text-muted leading-relaxed">
              Defined 30-second windows remove awkward exits and encourage genuine first impressions before extending.
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-6 space-y-2.5">
            <Lock className="w-5 h-5 text-foreground" />
            <h2 className="text-lg font-semibold text-foreground">Verified accounts &amp; 18+ safety</h2>
            <p className="text-sm text-muted leading-relaxed">
              Clerk authentication, explicit 18+ policy acknowledgment, and instant skip/report controls help protect every session.
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-6 space-y-2.5">
            <Users className="w-5 h-5 text-foreground" />
            <h2 className="text-lg font-semibold text-foreground">Creator handles &amp; paid 1:1 calls</h2>
            <p className="text-sm text-muted leading-relaxed">
              Share your verified <span className="font-mono text-foreground">supertime.wtf/you</span> link cleanly, accept UPI/card bookings, and keep 80% of earnings.
            </p>
          </div>
        </section>

        <section className="space-y-4 pt-10 border-t border-border">
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">
            Helpful field guides &amp; comparisons
          </h2>
          <ul className="space-y-3 text-sm sm:text-base">
            <li>
              <Link href="/compare/omegle-alternatives" className="text-foreground underline underline-offset-4 hover:opacity-80">
                Neutral comparison: Supertime (Free Supertalk) vs OmeTV vs Emerald Chat
              </Link>
            </li>
            <li>
              <Link href="/notes/omegle-alternatives-india" className="text-foreground underline underline-offset-4 hover:opacity-80">
                Best Omegle alternatives in India (2026) — safe, browser-first &amp; real
              </Link>
            </li>
            <li>
              <Link href="/notes/omegle-alternatives" className="text-foreground underline underline-offset-4 hover:opacity-80">
                Best Omegle alternatives in 2026 for meaningful 1-on-1 conversations
              </Link>
            </li>
            <li>
              <Link href="/notes/why-camera-shy-creatives-hate-video-calls" className="text-foreground underline underline-offset-4 hover:opacity-80">
                Why thoughtful people shy away from webcams (and how cinema lighting helps)
              </Link>
            </li>
          </ul>
        </section>

        <section className="space-y-6 pt-8 border-t border-border">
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
