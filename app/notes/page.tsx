import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { getAllNotes } from '../lib/notes';

export const metadata: Metadata = {
  title: 'Notes — Supertime',
  description:
    'Essays, field notes, and practical guides on monetizing your time, 30-second live video calls, creator storefronts, and building outside algorithmic feeds.',
  alternates: {
    canonical: 'https://supertime.wtf/notes',
  },
  openGraph: {
    title: 'Notes — Supertime',
    description:
      'Essays and practical guides on paid 1:1 calls, 30-second Supertalks, and valuing human presence.',
    url: 'https://supertime.wtf/notes',
  },
};

export default function NotesIndexPage() {
  const notes = getAllNotes();

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground font-sans antialiased transition-colors duration-300">
      <Header />

      <main className="flex-1 w-full px-6 sm:px-8 md:px-12 py-16 md:py-24 max-w-3xl mx-auto space-y-14">
        <div className="space-y-4">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted">
            Supertime Notes
          </p>
          <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight text-foreground leading-[1.08]">
            Writing on time, presence, and getting paid directly.
          </h1>
          <p className="text-base sm:text-lg text-muted leading-relaxed">
            Short field notes on why 30 seconds of honest signal beats an hour of empty scheduling, and how creators earn without ad feeds or monthly software tax.
          </p>
        </div>

        <div className="divide-y divide-border border-t border-b border-border">
          {notes.map((note) => (
            <article key={note.slug} className="py-8 group">
              <Link href={`/notes/${note.slug}`} className="block space-y-3">
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                  <time dateTime={note.date}>{note.date}</time>
                  <span>·</span>
                  <span>{note.readingMinutes} min read</span>
                  {note.tags.slice(0, 3).map((tag) => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 rounded-full border border-border text-[11px]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
                <h2 className="text-2xl font-semibold tracking-tight text-foreground group-hover:opacity-75 transition-opacity">
                  {note.title}
                </h2>
                <p className="text-sm sm:text-base text-muted leading-relaxed">
                  {note.description}
                </p>
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground pt-1">
                  Read note <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            </article>
          ))}
        </div>

        <section className="rounded-2xl border border-border bg-surface p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <h2 className="text-lg font-semibold text-foreground">
              Ready to stop giving your hours away?
            </h2>
            <p className="text-sm text-muted">
              Claim your link free, keep 90% of every paid call and product, or test a 30s live Supertalk.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/"
              className="px-4 py-2.5 rounded-lg bg-foreground text-background text-sm font-medium hover:opacity-90 transition-opacity"
            >
              Claim your link
            </Link>
            <Link
              href="/supertalks"
              className="px-4 py-2.5 rounded-lg border border-border text-sm font-medium text-foreground hover:bg-background transition-colors"
            >
              Try Supertalks
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
