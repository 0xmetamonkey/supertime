import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const ROOT = process.cwd();
const OUT_FILE = path.join(ROOT, 'docs', 'copy_inventory.md');

const COPY_JSX_ATTRS = new Set([
  'placeholder',
  'title',
  'aria-label',
  'aria-description',
  'alt',
  'label',
  'description',
  'subtitle',
  'heading',
  'message',
  'emptyMessage',
  'confirmLabel',
  'cancelLabel',
  'buttonText',
  'cta',
  'tooltip',
  'helperText',
  'errorMessage',
  'actionLabel',
]);

const COPY_OBJECT_KEYS = new Set([
  'label',
  'title',
  'subtitle',
  'description',
  'desc',
  'placeholder',
  'message',
  'error',
  'subject',
  'body',
  'text',
  'heading',
  'quote',
  'question',
  'answer',
  'summary',
  'cta',
  'actionLabel',
  'confirmLabel',
  'cancelLabel',
  'emptyText',
  'tooltip',
  'philosophy',
  'tagline',
  'badge',
  'oldWay',
  'supertimeWay',
  'feature',
  'buttonLabel',
  'helperText',
  'acceptedAnswer',
  'html',
  // LanguageContext keys
  'heroTitle',
  'heroSubtitle',
  'claimUsername',
  'claimBtn',
  'featHeader',
  'feat1Title',
  'feat1Desc',
  'feat2Title',
  'feat2Desc',
  'feat3Title',
  'feat3Desc',
  'meetHumans',
  'exploreAll',
  'beliefTitle',
  'beliefDesc',
  'readThoughts',
  'pricingTitle',
  'pricingDesc',
  'pricingFreeTitle',
  'pricingFreePrice',
  'pricingFreeDesc',
  'pricingProTitle',
  'pricingProPrice',
  'pricingProDesc',
  'roadmapTitle',
  'roadmapDesc',
  'explore',
  'about',
  'roadmap',
  'signIn',
  'dashboard',
  'backToSupertime',
  'wantToSearch',
  'exploreHumans',
]);

const COPY_CALL_NAMES = new Set([
  'showError',
  'showSuccess',
  'showToast',
  'toast',
  'customAlert',
  'alert',
  'confirm',
  'Notification',
]);

// Words to flag for human review against docs/glossary.md
const WATCH_PATTERNS = [
  { label: 'Fee drift (10%/90%/15%/85%)', re: /\b(10%|90%|15%|85%)\b/i },
  { label: 'Legacy tier (Inner Circle / Subscriber Exclusive)', re: /\b(inner circle|subscriber exclusive|editorial(s)?)\b/i },
  { label: 'Audience drift (fan / follower / admirer)', re: /\b(fans?|followers?|admirers?)\b/i },
  { label: 'Ping vs Buzz', re: /\bping(s|ed|ing)?\b/i },
  { label: 'Voice check (Empire / Energy Wallet / Good evening / tip jar)', re: /(10-year empire|energy wallet|good evening|tip jar)/i },
  { label: 'Legacy feature (roulette / hourglass)', re: /\b(roulette|hourglass)\b/i },
  { label: 'Generic SaaS (clout / monetize your)', re: /\b(clout|monetize your)\b/i },
];

const WAVES = [
  { id: 1, title: 'Wave 1 — First Impressions', desc: 'Landing, nav, auth, setup, about, pricing, SEO metadata, locales' },
  { id: 2, title: 'Wave 2 — Core Loop', desc: 'Creator profile storefront, dashboard, studio, settings, wallet, booking' },
  { id: 3, title: 'Wave 3 — Live & Social', desc: 'Chat, Buzz alerts, push notifications, Supertalks, TalkTime, live calls, dialogs' },
  { id: 4, title: 'Wave 4 — Discovery & Lore', desc: 'Explore, feed, notes, protocol, roadmap, fundraise, time-node, history, demo' },
  { id: 5, title: 'Wave 5 — System, API & Edge Copy', desc: 'API errors/emails/push payloads, legal pages, admin, helpers, service worker' },
];

function classifyWave(relPath) {
  const p = relPath.replace(/\\/g, '/');

  // Wave 1
  if (
    p === 'app/page.tsx' ||
    p === 'app/LandingPageClient.tsx' ||
    p === 'app/layout.tsx' ||
    p === 'app/manifest.ts' ||
    p.startsWith('app/components/landing/') ||
    p === 'app/components/Header.tsx' ||
    p === 'app/components/Footer.tsx' ||
    p === 'app/components/BottomNav.tsx' ||
    p === 'app/components/LanguageContext.tsx' ||
    p === 'app/components/OnboardingFlow.tsx' ||
    p.startsWith('app/about/') ||
    p.startsWith('app/pricing/') ||
    p.startsWith('app/setup/') ||
    p.startsWith('app/sign-in/') ||
    p.startsWith('app/sign-up/')
  ) {
    return 1;
  }

  // Wave 2
  if (
    p.startsWith('app/[username]/') ||
    p.startsWith('app/dashboard/') ||
    p.startsWith('app/studio/') ||
    p.startsWith('app/wallet/') ||
    /^app\/components\/(ProfileView|BookingSlider|BookingSlotModal|MoveMeModal|NetWorthModal|WalletPill|CreatorLinksSheet|ProfileProgressWidget|ProfileQRModal|IntroVideo.*|OmniPad|SharedOmniPad|Camera.*|AvatarCropper|CurrencySelector|PriceSlider)\.tsx$/.test(p)
  ) {
    return 2;
  }

  // Wave 3
  if (
    p.startsWith('app/chat/') ||
    p.startsWith('app/components/chat/') ||
    p.startsWith('app/supertalks/') ||
    p.startsWith('app/talktime/') ||
    p.startsWith('app/live/') ||
    p.startsWith('app/roulette/') ||
    p.startsWith('app/hourglass/') ||
    p.startsWith('app/components/Broadcast/') ||
    p.startsWith('app/components/Roulette/') ||
    p.startsWith('app/components/SuperCall/') ||
    p.startsWith('app/components/Hourglass/') ||
    /^app\/components\/(GlobalChatListener.*|IncomingCallRing|IncomingTalkTimeInvite|PingModal|PushNotificationManager|CallSignalWrapper|SafetyModal|ConfirmDialog|AlertDialog|FeedbackWidget|InstallPrompt|InAppBrowserPrompt|MediaCapabilityNotice|GearEchoTest)\.tsx$/.test(p)
  ) {
    return 3;
  }

  // Wave 4
  if (
    p.startsWith('app/explore/') ||
    p.startsWith('app/feed/') ||
    p.startsWith('app/notes/') ||
    p.startsWith('content/notes/') ||
    p.startsWith('app/protocol/') ||
    p.startsWith('app/components/protocol/') ||
    p.startsWith('app/roadmap/') ||
    p.startsWith('app/fundraise/') ||
    p.startsWith('app/time-node/') ||
    p.startsWith('app/history/') ||
    p.startsWith('app/demo/') ||
    p.startsWith('app/local-rtc/') ||
    /^app\/components\/(LaughsAvatar|NoteRichText|SupertimeLogo)\.tsx$/.test(p)
  ) {
    return 4;
  }

  // Wave 5
  return 5;
}

function walkFiles(dir, predicate, results = []) {
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.next') continue;
      walkFiles(full, predicate, results);
    } else if (predicate(full)) {
      results.push(full);
    }
  }
  return results;
}

function decodeHtml(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&lsquo;|&rsquo;/g, "'")
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&nbsp;/g, ' ');
}

function cleanText(raw, isHtml = false) {
  let s = raw;
  if (isHtml) {
    s = s
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<[^>]+>/g, ' ');
  }
  s = decodeHtml(s).replace(/\s+/g, ' ').trim();
  return s;
}

function looksHumanReadable(text, { strict = false } = {}) {
  if (!text) return false;
  if (text.length < 2) return false;
  // Must contain at least one letter (any Unicode script so hi/te/ta stay included!)
  if (!/\p{L}/u.test(text)) return false;
  // Skip URLs, paths, MIME types, data URIs, pure hex colors, Tailwind/CSS-ish tokens
  if (/^(https?:\/\/|mailto:|tel:|data:|\/[a-z0-9_/-]+$)/i.test(text)) return false;
  if (/^#[0-9a-f]{3,8}$/i.test(text)) return false;
  if (/^(application|image|video|audio|text)\//i.test(text)) return false;
  if (/^[a-z0-9_]+:[a-z0-9_${}-]+$/i.test(text)) return false; // Redis/Ably keys
  if (/^[a-z0-9-]+(\s+[a-z0-9-:/[\].]+){2,}$/.test(text) && /(flex|grid|bg-|text-|px-|py-|rounded-|border-|items-|justify-|hover:|dark:)/.test(text)) return false;
  if (strict) {
    // Reject obvious snake_case / camelCase / kebab-case identifiers
    if (/^[a-z0-9_.-]+$/i.test(text) && !/^[A-Z][a-z]+$/.test(text)) return false;
    if (/^[a-z]+[A-Z][a-zA-Z0-9]*$/.test(text)) return false;
  }
  // Skip pure variable templates like "${foo}"
  if (/^(\$\{\.\.\.\}\s*)+$/.test(text)) return false;
  return true;
}

function templateToText(node) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return node.text;
  }
  if (ts.isTemplateExpression(node)) {
    let out = node.head.text;
    for (const span of node.templateSpans) {
      out += '${...}' + span.literal.text;
    }
    return out;
  }
  return null;
}

function getLine(sourceFile, node) {
  return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
}

function getPropName(nameNode) {
  if (ts.isIdentifier(nameNode)) return nameNode.text;
  if (ts.isStringLiteral(nameNode)) return nameNode.text;
  return null;
}

function extractFromTS(filePath, relPath) {
  const code = fs.readFileSync(filePath, 'utf8');
  const scriptKind = filePath.endsWith('.tsx')
    ? ts.ScriptKind.TSX
    : filePath.endsWith('.js') || filePath.endsWith('.mjs')
      ? ts.ScriptKind.JS
      : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true, scriptKind);
  const items = [];
  const seen = new Set();

  const add = (node, kind, raw, opts = {}) => {
    if (!raw) return;
    const isHtml = opts.isHtml || false;
    const cleaned = cleanText(raw, isHtml);
    if (!looksHumanReadable(cleaned, opts)) return;
    const line = getLine(sf, node);
    const dedupKey = `${line}|${cleaned}`;
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);
    items.push({ line, kind, text: cleaned });
  };

  const isInsideConsole = (node) => {
    let cur = node.parent;
    while (cur) {
      if (ts.isCallExpression(cur) && ts.isPropertyAccessExpression(cur.expression)) {
        const obj = cur.expression.expression;
        if (ts.isIdentifier(obj) && obj.text === 'console') return true;
      }
      if (ts.isPropertyAssignment(cur) || ts.isJsxAttribute(cur)) break;
      cur = cur.parent;
    }
    return false;
  };

  const extractStringBranches = (expr, kind, opts = {}) => {
    if (!expr) return;
    const str = templateToText(expr);
    if (str !== null) {
      add(expr, kind, str, opts);
      return;
    }
    if (ts.isConditionalExpression(expr)) {
      extractStringBranches(expr.whenTrue, kind, opts);
      extractStringBranches(expr.whenFalse, kind, opts);
      return;
    }
    if (ts.isParenthesizedExpression(expr)) {
      extractStringBranches(expr.expression, kind, opts);
      return;
    }
    if (ts.isBinaryExpression(expr)) {
      const op = expr.operatorToken.kind;
      if (
        op === ts.SyntaxKind.BarBarToken ||
        op === ts.SyntaxKind.QuestionQuestionToken ||
        op === ts.SyntaxKind.AmpersandAmpersandToken
      ) {
        extractStringBranches(expr.right, kind, opts);
        if (op !== ts.SyntaxKind.AmpersandAmpersandToken) {
          extractStringBranches(expr.left, kind, opts);
        }
      }
    }
  };

  const isInsideJsxElement = (node) => {
    return ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent);
  };

  const isSkippedJsxTag = (node) => {
    let cur = node.parent;
    if (ts.isJsxElement(cur)) {
      const tag = cur.openingElement.tagName.getText(sf);
      if (tag === 'script' || tag === 'style' || tag === 'svg' || tag === 'path') return true;
    }
    return false;
  };

  const visit = (node) => {
    // 1. JSX Text
    if (ts.isJsxText(node)) {
      if (!isSkippedJsxTag(node)) {
        add(node, 'jsx', node.getText(sf));
      }
      return;
    }

    // 2. JSX Expression directly as child: {cond ? 'Yes' : 'No'}
    if (ts.isJsxExpression(node) && node.expression && isInsideJsxElement(node) && !isSkippedJsxTag(node)) {
      extractStringBranches(node.expression, 'jsx-expr', { strict: true });
    }

    // 3. JSX Attributes
    if (ts.isJsxAttribute(node) && node.initializer) {
      const attrName = node.name.getText(sf);
      if (COPY_JSX_ATTRS.has(attrName)) {
        if (ts.isStringLiteral(node.initializer)) {
          add(node.initializer, `attr:${attrName}`, node.initializer.text);
        } else if (ts.isJsxExpression(node.initializer) && node.initializer.expression) {
          extractStringBranches(node.initializer.expression, `attr:${attrName}`);
        }
      }
    }

    // 4. Object property assignments (labels, titles, API errors, emails, i18n)
    if (ts.isPropertyAssignment(node)) {
      const propName = getPropName(node.name);
      if (propName && COPY_OBJECT_KEYS.has(propName)) {
        const isHtml = propName === 'html';
        // Skip `type: 'error'` etc. (not in COPY_OBJECT_KEYS); skip pure single-word technical values in strict keys
        const strict = propName === 'body' || propName === 'text' || propName === 'badge';
        const val = node.initializer;
        if (!isInsideConsole(node)) {
          extractStringBranches(val, `prop:${propName}`, { isHtml, strict });
        }
      }
    }

    // 5. Known UI/notification calls
    if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
      const expr = node.expression;
      const name = ts.isIdentifier(expr)
        ? expr.text
        : ts.isPropertyAccessExpression(expr)
          ? expr.name.text
          : null;
      if (name && COPY_CALL_NAMES.has(name) && node.arguments && node.arguments.length > 0 && !isInsideConsole(node)) {
        extractStringBranches(node.arguments[0], `call:${name}`);
        if (name === 'Notification' && node.arguments[1] && ts.isObjectLiteralExpression(node.arguments[1])) {
          // Handled automatically when visiting PropertyAssignment children
        }
      }
    }

    // 6. Variable initializers named with copy-like names in LanguageContext / JSON-LD etc.
    ts.forEachChild(node, visit);
  };

  visit(sf);
  return items.sort((a, b) => a.line - b.line);
}

function extractFromMarkdown(filePath) {
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  const items = [];
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw || raw === '---') continue;
    const isMeta = /^(slug|date|author|tags):/i.test(raw);
    if (isMeta) continue;
    const kind = raw.startsWith('#') ? 'md-heading' : raw.startsWith('title:') ? 'md-title' : raw.startsWith('description:') ? 'md-desc' : raw.startsWith('>') ? 'md-quote' : 'md-text';
    const cleaned = raw
      .replace(/^title:\s*/i, '')
      .replace(/^description:\s*/i, '')
      .replace(/^#+\s*/, '')
      .replace(/^>\s*/, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (looksHumanReadable(cleaned)) {
      items.push({ line: i + 1, kind, text: cleaned });
    }
  }
  return items;
}

function escapeMdCell(str) {
  const max = 220;
  const trimmed = str.length > max ? str.slice(0, max - 1) + '…' : str;
  return trimmed.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function main() {
  const tsFiles = walkFiles(path.join(ROOT, 'app'), (f) => /\.(tsx|ts)$/.test(f));
  const mdFiles = walkFiles(path.join(ROOT, 'content'), (f) => /\.md$/.test(f));
  const extraFiles = [];
  const swPath = path.join(ROOT, 'public', 'sw.js');
  if (fs.existsSync(swPath)) extraFiles.push(swPath);

  const allFiles = [...tsFiles, ...mdFiles, ...extraFiles].sort();
  const byWave = new Map(WAVES.map((w) => [w.id, []]));
  const driftHits = [];
  let totalStrings = 0;
  let filesWithCopy = 0;

  for (const filePath of allFiles) {
    const rel = path.relative(ROOT, filePath).replace(/\\/g, '/');
    const items = filePath.endsWith('.md')
      ? extractFromMarkdown(filePath)
      : extractFromTS(filePath, rel);

    if (items.length === 0) continue;
    filesWithCopy++;
    totalStrings += items.length;

    const waveId = classifyWave(rel);
    byWave.get(waveId).push({ rel, items });

    for (const item of items) {
      // Skip JSON/key-like watch hits on pure prop names inside technical files
      for (const wp of WATCH_PATTERNS) {
        if (wp.re.test(item.text)) {
          // Ignore harmless CSS percentage widths or Tailwind strings
          if (wp.label.startsWith('Fee drift') && /(bg-|h-\[|w-\[|max-w|top-|bottom-|left-|right-|hsl\(|rotate\()/i.test(item.text)) {
            continue;
          }
          driftHits.push({ waveId, rel, line: item.line, kind: item.kind, flag: wp.label, text: item.text });
        }
      }
    }
  }

  const out = [];
  out.push('# Supertime Copy Inventory');
  out.push('');
  out.push('> Auto-generated by [`scripts/extract-copy.mjs`](../scripts/extract-copy.mjs) using the TypeScript AST. Re-run anytime with `node scripts/extract-copy.mjs`.');
  out.push(`> Generated: **${new Date().toISOString().slice(0, 10)}** · Files with copy: **${filesWithCopy}** · Extracted strings: **${totalStrings}** · Glossary/review flags: **${driftHits.length}**`);
  out.push('');
  out.push('Review every string against [`docs/glossary.md`](./glossary.md) using the 4-question intent test:');
  out.push('1. **Truth** — factually accurate today (flat **20%** fee / keep **80%**).');
  out.push('2. **Clarity** — understood in 1 second on a phone.');
  out.push('3. **Lexicon** — matches canonical Supertime words (`Believer`, `Believer Circle`, `Buzz`, `Feast`, `Sesh`/`session`).');
  out.push('4. **Voice & Cut Test** — right register (*Calm Sanctuary* vs *Internet-Native*), and necessary.');
  out.push('');
  out.push('---');
  out.push('');
  out.push('## Summary by Wave');
  out.push('');
  out.push('| Wave | Scope | Files | Strings |');
  out.push('| :--- | :--- | ---: | ---: |');
  for (const w of WAVES) {
    const entries = byWave.get(w.id);
    const count = entries.reduce((sum, e) => sum + e.items.length, 0);
    out.push(`| [${w.title}](#wave-${w.id}) | ${w.desc} | ${entries.length} | ${count} |`);
  }
  out.push('');
  out.push('---');
  out.push('');
  out.push('## Flagged for Review (Glossary / Watch-Words)');
  out.push('');
  if (driftHits.length === 0) {
    out.push('_No watch-word hits found._');
  } else {
    out.push('| Wave | Location | Flag | Copy |');
    out.push('| :---: | :--- | :--- | :--- |');
    for (const h of driftHits) {
      out.push(`| W${h.waveId} | \`${h.rel}:${h.line}\` | ${h.flag} | ${escapeMdCell(h.text)} |`);
    }
  }
  out.push('');

  for (const w of WAVES) {
    const entries = byWave.get(w.id).sort((a, b) => a.rel.localeCompare(b.rel));
    const count = entries.reduce((sum, e) => sum + e.items.length, 0);
    out.push('---');
    out.push('');
    out.push(`<a id="wave-${w.id}"></a>`);
    out.push(`## ${w.title}`);
    out.push('');
    out.push(`_${w.desc} — ${entries.length} files, ${count} strings._`);
    out.push('');
    for (const entry of entries) {
      out.push(`<details>`);
      out.push(`<summary><strong><code>${entry.rel}</code></strong> (${entry.items.length})</summary>`);
      out.push('');
      out.push('| Line | Kind | Copy |');
      out.push('| ---: | :--- | :--- |');
      for (const item of entry.items) {
        out.push(`| ${item.line} | \`${item.kind}\` | ${escapeMdCell(item.text)} |`);
      }
      out.push('');
      out.push('</details>');
      out.push('');
    }
  }

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, out.join('\n'), 'utf8');
  console.log(`Wrote ${path.relative(ROOT, OUT_FILE)}: ${filesWithCopy} files, ${totalStrings} strings, ${driftHits.length} flags`);
}

main();
