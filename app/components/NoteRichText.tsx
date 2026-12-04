import React from 'react';
import Link from 'next/link';

const TOKEN_RE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;

export default function NoteRichText({ text }: { text: string }) {
  const parts = text.split(TOKEN_RE);

  return (
    <>
      {parts.map((part, idx) => {
        if (!part) return null;
        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <strong key={idx} className="font-semibold text-foreground">
              {part.slice(2, -2)}
            </strong>
          );
        }
        if (part.startsWith('`') && part.endsWith('`')) {
          return (
            <code
              key={idx}
              className="px-1.5 py-0.5 rounded bg-surface border border-border text-[0.9em] font-mono text-foreground"
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (linkMatch) {
          const [, label, href] = linkMatch;
          const isInternal = href.startsWith('/');
          if (isInternal) {
            return (
              <Link
                key={idx}
                href={href}
                className="underline underline-offset-4 decoration-border hover:decoration-foreground text-foreground transition-colors"
              >
                {label}
              </Link>
            );
          }
          return (
            <a
              key={idx}
              href={href}
              target={href.startsWith('https://supertime.wtf') ? undefined : '_blank'}
              rel={href.startsWith('https://supertime.wtf') ? undefined : 'noopener noreferrer'}
              className="underline underline-offset-4 decoration-border hover:decoration-foreground text-foreground transition-colors"
            >
              {label}
            </a>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
}
