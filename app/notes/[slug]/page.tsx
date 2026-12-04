import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import Header from '../../components/Header';
import Footer from '../../components/Footer';
import NoteRichText from '../../components/NoteRichText';
import { getAllNotes, getNoteBySlug, parseNoteBlocks } from '../../lib/notes';

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateStaticParams() {
  return getAllNotes().map((note) => ({ slug: note.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const note = getNoteBySlug(slug);
  if (!note) {
    return { title: 'Note not found — Supertime' };
  }

  const canonical = `https://supertime.wtf/notes/${note.slug}`;
  return {
    title: `${note.title} — Supertime`,
    description: note.description,
    alternates: { canonical },
    openGraph: {
      type: 'article',
      url: canonical,
      title: note.title,
      description: note.description,
      publishedTime: note.date,
      authors: [note.author],
    },
  };
}

export default async function NoteDetailPage({ params }: Props) {
  const { slug } = await params;
  const note = getNoteBySlug(slug);
  if (!note) notFound();

  const blocks = parseNoteBlocks(note.content);
  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: note.title,
    description: note.description,
    datePublished: note.date,
    dateModified: note.date,
    author: {
      '@type': 'Organization',
      name: note.author,
      url: 'https://supertime.wtf',
    },
    publisher: {
      '@type': 'Organization',
      name: 'Supertime',
      url: 'https://supertime.wtf',
    },
    mainEntityOfPage: `https://supertime.wtf/notes/${note.slug}`,
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground font-sans antialiased transition-colors duration-300">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }}
      />
      <Header />

      <main className="flex-1 w-full px-6 sm:px-8 md:px-12 py-14 md:py-20 max-w-2xl mx-auto space-y-10">
        <Link
          href="/notes"
          className="inline-flex items-center gap-2 text-sm text-muted hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> All notes
        </Link>

        <header className="space-y-4 border-b border-border pb-8">
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
            <time dateTime={note.date}>{note.date}</time>
            <span>·</span>
            <span>{note.readingMinutes} min read</span>
            <span>·</span>
            <span>{note.author}</span>
          </div>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-semibold tracking-tight text-foreground leading-[1.1]">
            {note.title}
          </h1>
          {note.description && (
            <p className="text-lg text-muted leading-relaxed">{note.description}</p>
          )}
        </header>

        <article className="space-y-6 text-base sm:text-[17px] leading-relaxed text-foreground/90">
          {blocks.map((block, i) => {
            if (block.type === 'h2') {
              return (
                <h2
                  key={i}
                  className="text-2xl font-semibold tracking-tight text-foreground pt-4"
                >
                  {block.text}
                </h2>
              );
            }
            if (block.type === 'h3') {
              return (
                <h3
                  key={i}
                  className="text-lg font-semibold tracking-tight text-foreground pt-2"
                >
                  {block.text}
                </h3>
              );
            }
            if (block.type === 'blockquote') {
              return (
                <blockquote
                  key={i}
                  className="border-l-2 border-foreground pl-4 py-1 text-foreground font-medium italic"
                >
                  <NoteRichText text={block.text} />
                </blockquote>
              );
            }
            if (block.type === 'ul') {
              return (
                <ul key={i} className="list-disc pl-6 space-y-2.5 text-muted">
                  {block.items.map((item, j) => (
                    <li key={j}>
                      <NoteRichText text={item} />
                    </li>
                  ))}
                </ul>
              );
            }
            return (
              <p key={i} className="text-muted">
                <NoteRichText text={block.text} />
              </p>
            );
          })}
        </article>

        <section className="rounded-2xl border border-border bg-surface p-6 sm:p-8 space-y-4">
          <h2 className="text-lg font-semibold text-foreground">
            Put a price on your time at supertime.wtf
          </h2>
          <p className="text-sm text-muted leading-relaxed">
            Create your free handle for paid 1:1 sessions and digital products, or drop into 30-second live Supertalks with +time extensions.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/"
              className="px-4 py-2.5 rounded-lg bg-foreground text-background text-sm font-medium hover:opacity-90 transition-opacity"
            >
              Claim supertime.wtf/you
            </Link>
            <Link
              href="/supertalks"
              className="px-4 py-2.5 rounded-lg border border-border text-sm font-medium text-foreground hover:bg-background transition-colors"
            >
              Enter Supertalks
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
