import fs from 'fs';
import path from 'path';

export interface NoteMeta {
  slug: string;
  title: string;
  description: string;
  date: string;
  author: string;
  tags: string[];
  readingMinutes: number;
}

export interface NoteEntry extends NoteMeta {
  content: string;
}

const NOTES_DIR = path.join(process.cwd(), 'content', 'notes');

function parseFrontmatter(raw: string): { data: Record<string, string>; body: string } {
  const normalized = raw.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    return { data: {}, body: normalized };
  }
  const endIdx = normalized.indexOf('\n---\n', 4);
  if (endIdx === -1) {
    return { data: {}, body: normalized };
  }
  const header = normalized.slice(4, endIdx);
  const body = normalized.slice(endIdx + 5).trim();
  const data: Record<string, string> = {};

  for (const line of header.split('\n')) {
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim();
    let val = line.slice(colon + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    data[key] = val;
  }

  return { data, body };
}

function estimateReadingMinutes(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 210));
}

export function getAllNotes(): NoteMeta[] {
  if (!fs.existsSync(NOTES_DIR)) return [];
  const files = fs.readdirSync(NOTES_DIR).filter((f) => f.endsWith('.md'));

  const notes = files.map((file) => {
    const raw = fs.readFileSync(path.join(NOTES_DIR, file), 'utf8');
    const { data, body } = parseFrontmatter(raw);
    const slug = (data.slug || file.replace(/\.md$/, '')).trim();
    const tags = (data.tags || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    return {
      slug,
      title: data.title || slug,
      description: data.description || '',
      date: data.date || '2026-12-04',
      author: data.author || 'Supertime',
      tags,
      readingMinutes: estimateReadingMinutes(body),
    };
  });

  return notes.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.slug.localeCompare(b.slug)));
}

export function getNoteBySlug(slug: string): NoteEntry | null {
  if (!fs.existsSync(NOTES_DIR)) return null;
  const files = fs.readdirSync(NOTES_DIR).filter((f) => f.endsWith('.md'));

  for (const file of files) {
    const raw = fs.readFileSync(path.join(NOTES_DIR, file), 'utf8');
    const { data, body } = parseFrontmatter(raw);
    const fileSlug = (data.slug || file.replace(/\.md$/, '')).trim();
    if (fileSlug !== slug) continue;

    const tags = (data.tags || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    return {
      slug: fileSlug,
      title: data.title || fileSlug,
      description: data.description || '',
      date: data.date || '2026-12-04',
      author: data.author || 'Supertime',
      tags,
      readingMinutes: estimateReadingMinutes(body),
      content: body,
    };
  }

  return null;
}

export type NoteBlock =
  | { type: 'h2'; text: string }
  | { type: 'h3'; text: string }
  | { type: 'blockquote'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'p'; text: string };

export function parseNoteBlocks(markdown: string): NoteBlock[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: NoteBlock[] = [];
  let paragraph: string[] = [];
  let listItems: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length > 0) {
      blocks.push({ type: 'p', text: paragraph.join(' ') });
      paragraph = [];
    }
  };

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push({ type: 'ul', items: listItems });
      listItems = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }
    if (line.startsWith('## ')) {
      flushParagraph();
      flushList();
      blocks.push({ type: 'h2', text: line.slice(3).trim() });
      continue;
    }
    if (line.startsWith('### ')) {
      flushParagraph();
      flushList();
      blocks.push({ type: 'h3', text: line.slice(4).trim() });
      continue;
    }
    if (line.startsWith('> ')) {
      flushParagraph();
      flushList();
      blocks.push({ type: 'blockquote', text: line.slice(2).trim() });
      continue;
    }
    if (line.startsWith('- ') || line.startsWith('* ')) {
      flushParagraph();
      listItems.push(line.slice(2).trim());
      continue;
    }
    flushList();
    paragraph.push(line);
  }

  flushParagraph();
  flushList();
  return blocks;
}
