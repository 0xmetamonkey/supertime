/* eslint-disable @next/next/no-img-element */
'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  Sparkles,
  Lock,
  Headphones,
  Image as ImageIcon,
  Layers,
  Loader2,
  Share2,
  Check,
  Trash2,
  ArrowUp,
  X,
  BadgeCheck,
  ExternalLink,
  RefreshCw,
  Clock,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import LaughsAvatar from '../components/LaughsAvatar';
import { useConfirmDialog } from '../components/ConfirmDialog';
import { useAlertDialog } from '../components/AlertDialog';
import {
  FeedFilter,
  FeedPageResponse,
  FeedPost,
  formatRelativeTime,
  formatTimeRemaining,
  isSafeMediaUrl,
  parseFeedContentBlocks,
} from '../lib/feedTypes';

interface FeedViewer {
  isSignedIn: boolean;
  username: string | null;
  displayName: string;
  profileImage: string;
  role: string;
  isVerified: boolean;
}

const FILTER_OPTIONS: { id: FeedFilter; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'all', label: 'All', icon: Layers },
  { id: 'audio', label: 'Audio', icon: Headphones },
  { id: 'media', label: 'Media', icon: ImageIcon },
  { id: 'exclusive', label: 'Exclusive', icon: Lock },
];

const PAGE_SIZE = 10;
const COLLAPSE_CHAR_THRESHOLD = 460;

function postKey(post: FeedPost): string {
  return `${post.author.username}:${post.id}`;
}

function mergeUniquePosts(existing: FeedPost[], incoming: FeedPost[], prepend = false): FeedPost[] {
  const seen = new Set<string>();
  const ordered = prepend ? [...incoming, ...existing] : [...existing, ...incoming];
  const merged: FeedPost[] = [];
  for (const item of ordered) {
    const k = postKey(item);
    if (seen.has(k)) continue;
    seen.add(k);
    merged.push(item);
  }
  return merged;
}

/**
 * Safely renders a small subset of inline markdown (`**bold**`, `*italic*`,
 * `` `code` ``, `[label](url)`) as React elements with zero raw HTML injection.
 */
function renderInlineMarkdown(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern = /(\*\*([^*]+)\*\*|\*([^*\n]+)\*|`([^`\n]+)`|\[([^\]]+)\]\(([^)\s]+)\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let partIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const key = `${keyPrefix}-${partIdx++}`;
    if (match[2] !== undefined) {
      nodes.push(
        <strong key={key} className="font-semibold text-foreground">
          {match[2]}
        </strong>
      );
    } else if (match[3] !== undefined) {
      nodes.push(
        <em key={key} className="italic">
          {match[3]}
        </em>
      );
    } else if (match[4] !== undefined) {
      nodes.push(
        <code
          key={key}
          className="px-1.5 py-0.5 rounded bg-background border border-border text-[0.85em] font-mono text-foreground"
        >
          {match[4]}
        </code>
      );
    } else if (match[5] !== undefined && match[6] !== undefined) {
      if (isSafeMediaUrl(match[6])) {
        nodes.push(
          <a
            key={key}
            href={match[6]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-foreground underline decoration-border hover:decoration-foreground underline-offset-4 transition-colors"
          >
            {match[5]}
          </a>
        );
      } else {
        nodes.push(match[5]);
      }
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function SafeTextBlock({ text, keyPrefix }: { text: string; keyPrefix: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-2.5">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={`${keyPrefix}-br-${i}`} className="h-1" />;

        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={`${keyPrefix}-h3-${i}`} className="text-base font-semibold text-foreground pt-1">
              {renderInlineMarkdown(trimmed.slice(4), `${keyPrefix}-${i}`)}
            </h4>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h3 key={`${keyPrefix}-h2-${i}`} className="text-lg font-semibold text-foreground pt-1">
              {renderInlineMarkdown(trimmed.slice(3), `${keyPrefix}-${i}`)}
            </h3>
          );
        }
        if (trimmed.startsWith('# ')) {
          return (
            <h3 key={`${keyPrefix}-h1-${i}`} className="text-xl font-bold text-foreground pt-1">
              {renderInlineMarkdown(trimmed.slice(2), `${keyPrefix}-${i}`)}
            </h3>
          );
        }
        if (trimmed.startsWith('> ')) {
          return (
            <blockquote
              key={`${keyPrefix}-q-${i}`}
              className="border-l-2 border-foreground/30 pl-3.5 italic text-muted"
            >
              {renderInlineMarkdown(trimmed.slice(2), `${keyPrefix}-${i}`)}
            </blockquote>
          );
        }
        return (
          <p key={`${keyPrefix}-p-${i}`} className="text-[15px] leading-relaxed text-foreground/90">
            {renderInlineMarkdown(line, `${keyPrefix}-${i}`)}
          </p>
        );
      })}
    </div>
  );
}

type MediaCarouselItem =
  | { type: 'image'; url: string; alt: string }
  | { type: 'video'; url: string };

function MediaCarousel({
  items,
  title,
  isLockedForViewer,
}: {
  items: MediaCarouselItem[];
  title: string;
  isLockedForViewer: boolean;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  if (items.length === 0) return null;

  const goToSlide = (index: number) => {
    const el = scrollRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(items.length - 1, index));
    el.scrollTo({ left: clamped * el.clientWidth, behavior: 'smooth' });
    setActiveIndex(clamped);
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el || el.clientWidth === 0) return;
    const nextIdx = Math.round(el.scrollLeft / el.clientWidth);
    if (nextIdx !== activeIndex) {
      setActiveIndex(Math.max(0, Math.min(items.length - 1, nextIdx)));
    }
  };

  // Single media item: crisp standalone frame without carousel chrome
  if (items.length === 1) {
    const item = items[0];
    return (
      <div className="relative w-full overflow-hidden rounded-2xl bg-background">
        {item.type === 'image' ? (
          <img
            src={item.url}
            alt={item.alt || title}
            loading="lazy"
            className={`w-full h-auto max-h-[520px] object-cover block ${
              isLockedForViewer ? 'blur-md scale-105 opacity-75' : ''
            }`}
          />
        ) : (
          <video
            src={item.url}
            controls={!isLockedForViewer}
            controlsList="nodownload"
            playsInline
            preload="metadata"
            className={`w-full max-h-[520px] bg-black block ${
              isLockedForViewer ? 'blur-md scale-105 opacity-75' : ''
            }`}
          />
        )}
        {isLockedForViewer && (
          <div className="absolute inset-0 bg-background/35 flex items-center justify-center">
            <div className="w-12 h-12 rounded-full bg-background/85 backdrop-blur-sm border border-border flex items-center justify-center">
              <Lock className="w-5 h-5 text-amber-500" />
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative w-full overflow-hidden rounded-2xl bg-background group">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar scroll-smooth overscroll-x-contain"
      >
        {items.map((item, idx) => (
          <div
            key={`${item.type}-${item.url}-${idx}`}
            className="relative w-full shrink-0 snap-center aspect-[4/5] sm:aspect-[4/3] max-h-[520px] bg-black/5 dark:bg-black/30 flex items-center justify-center overflow-hidden"
          >
            {item.type === 'image' ? (
              <img
                src={item.url}
                alt={item.alt || `${title} (${idx + 1}/${items.length})`}
                loading="lazy"
                draggable={false}
                className={`w-full h-full object-cover select-none ${
                  isLockedForViewer ? 'blur-md scale-105 opacity-75' : ''
                }`}
              />
            ) : (
              <video
                src={item.url}
                controls={!isLockedForViewer}
                controlsList="nodownload"
                playsInline
                preload="metadata"
                className={`w-full h-full object-contain bg-black ${
                  isLockedForViewer ? 'blur-md scale-105 opacity-75' : ''
                }`}
              />
            )}
            {isLockedForViewer && (
              <div className="absolute inset-0 bg-background/35 flex items-center justify-center">
                <div className="w-12 h-12 rounded-full bg-background/85 backdrop-blur-sm border border-border flex items-center justify-center">
                  <Lock className="w-5 h-5 text-amber-500" />
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Counter pill */}
      <div className="pointer-events-none absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md text-white text-[11px] font-semibold tabular-nums">
        {activeIndex + 1} / {items.length}
      </div>

      {/* Desktop prev / next buttons */}
      {activeIndex > 0 && (
        <button
          type="button"
          onClick={() => goToSlide(activeIndex - 1)}
          aria-label="Previous media"
          className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 text-white backdrop-blur-md items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      )}
      {activeIndex < items.length - 1 && (
        <button
          type="button"
          onClick={() => goToSlide(activeIndex + 1)}
          aria-label="Next media"
          className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 text-white backdrop-blur-md items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      )}

      {/* Pagination dots */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-black/40 backdrop-blur-md">
        {items.map((_, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => goToSlide(idx)}
            aria-label={`View slide ${idx + 1}`}
            className={`h-1.5 rounded-full transition-all cursor-pointer ${
              idx === activeIndex ? 'w-4 bg-white' : 'w-1.5 bg-white/50 hover:bg-white/80'
            }`}
          />
        ))}
      </div>
    </div>
  );
}

function FeedCardSkeleton() {
  return (
    <div className="space-y-3 animate-pulse">
      <div className="flex items-center gap-3 px-1">
        <div className="w-10 h-10 rounded-full bg-surface shrink-0" />
        <div className="space-y-1.5 flex-1">
          <div className="h-3.5 w-32 bg-surface rounded" />
          <div className="h-2.5 w-20 bg-surface rounded" />
        </div>
      </div>
      <div className="bg-surface rounded-2xl p-5 space-y-2.5">
        <div className="h-5 w-3/4 bg-background/70 rounded" />
        <div className="h-3.5 w-full bg-background/60 rounded" />
        <div className="h-3.5 w-5/6 bg-background/60 rounded" />
      </div>
      <div className="h-52 w-full bg-surface rounded-2xl" />
    </div>
  );
}

export default function FeedClient({
  initialPage,
  initialFilter,
  initialQuery,
  initialUsernameFilter,
  highlightedPostId,
  viewer,
}: {
  initialPage: FeedPageResponse;
  initialFilter: FeedFilter;
  initialQuery: string;
  initialUsernameFilter: string;
  highlightedPostId: string | null;
  viewer: FeedViewer;
}) {
  const [posts, setPosts] = useState<FeedPost[]>(initialPage.items);
  const [nextCursor, setNextCursor] = useState<string | null>(initialPage.nextCursor);
  const [hasMore, setHasMore] = useState<boolean>(initialPage.hasMore);
  const [total, setTotal] = useState<number>(initialPage.total);
  const [latestTimestamp, setLatestTimestamp] = useState<number>(initialPage.latestTimestamp);

  const [filter, setFilter] = useState<FeedFilter>(initialFilter);
  const [searchInput, setSearchInput] = useState<string>(initialQuery);
  const [activeQuery, setActiveQuery] = useState<string>(initialQuery);
  const [usernameFilter, setUsernameFilter] = useState<string>(initialUsernameFilter);

  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isRefreshingList, setIsRefreshingList] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(initialPage.error || null);
  const [pendingNewPosts, setPendingNewPosts] = useState<FeedPost[]>([]);
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const isFirstFilterRender = useRef(true);
  const latestTsRef = useRef<number>(initialPage.latestTimestamp);
  const postsRef = useRef<FeedPost[]>(initialPage.items);
  const activeFilterRef = useRef<FeedFilter>(initialFilter);
  const activeQueryRef = useRef<string>(initialQuery);
  const usernameFilterRef = useRef<string>(initialUsernameFilter);
  const isFetchingRef = useRef(false);

  const { confirm, ConfirmDialog } = useConfirmDialog();
  const { alert: customAlert, AlertDialog } = useAlertDialog();

  latestTsRef.current = latestTimestamp;
  postsRef.current = posts;
  activeFilterRef.current = filter;
  activeQueryRef.current = activeQuery;
  usernameFilterRef.current = usernameFilter;

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setActiveQuery(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Build query URL helper
  const buildApiUrl = useCallback(
    (opts: {
      cursor?: string | null;
      since?: number | null;
      nextFilter?: FeedFilter;
      nextQuery?: string;
      nextUsername?: string;
    }) => {
      const params = new URLSearchParams();
      params.set('limit', String(PAGE_SIZE));
      const f = opts.nextFilter ?? activeFilterRef.current;
      const q = opts.nextQuery ?? activeQueryRef.current;
      const u = opts.nextUsername ?? usernameFilterRef.current;
      if (f && f !== 'all') params.set('filter', f);
      if (q) params.set('q', q);
      if (u) params.set('username', u);
      if (opts.cursor) params.set('cursor', opts.cursor);
      if (opts.since && opts.since > 0) params.set('since', String(opts.since));
      return `/api/feed?${params.toString()}`;
    },
    []
  );

  // Sync URL params softly without full reload when filter/search/username change
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (filter !== 'all') url.searchParams.set('filter', filter);
    else url.searchParams.delete('filter');

    if (activeQuery) url.searchParams.set('q', activeQuery);
    else url.searchParams.delete('q');

    if (usernameFilter) url.searchParams.set('username', usernameFilter);
    else url.searchParams.delete('username');

    window.history.replaceState({}, '', url.pathname + url.search);
  }, [filter, activeQuery, usernameFilter]);

  // Re-fetch page 1 when filter / search / username change
  const refreshFromStart = useCallback(
    async (opts?: { nextFilter?: FeedFilter; nextQuery?: string; nextUsername?: string }) => {
      setIsRefreshingList(true);
      setLoadError(null);
      setPendingNewPosts([]);
      try {
        const res = await fetch(
          buildApiUrl({
            nextFilter: opts?.nextFilter,
            nextQuery: opts?.nextQuery,
            nextUsername: opts?.nextUsername,
          }),
          { cache: 'no-store' }
        );
        if (!res.ok) throw new Error('Failed to fetch feed');
        const data: FeedPageResponse = await res.json();
        setPosts(data.items || []);
        setNextCursor(data.nextCursor);
        setHasMore(Boolean(data.hasMore));
        setTotal(data.total || 0);
        setLatestTimestamp(data.latestTimestamp || 0);
        if (data.error) setLoadError(data.error);
      } catch (err) {
        console.error('[Feed] Refresh failed:', err);
        setLoadError('Could not refresh the feed. Please try again.');
      } finally {
        setIsRefreshingList(false);
      }
    },
    [buildApiUrl]
  );

  useEffect(() => {
    if (isFirstFilterRender.current) {
      isFirstFilterRender.current = false;
      return;
    }
    void refreshFromStart({ nextFilter: filter, nextQuery: activeQuery, nextUsername: usernameFilter });
  }, [filter, activeQuery, usernameFilter, refreshFromStart]);

  // Fetch next page for infinite scroll
  const loadMore = useCallback(async () => {
    if (isFetchingRef.current || !hasMore || !nextCursor || isRefreshingList) return;
    isFetchingRef.current = true;
    setIsLoadingMore(true);
    setLoadError(null);
    try {
      const res = await fetch(buildApiUrl({ cursor: nextCursor }), { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load more posts');
      const data: FeedPageResponse = await res.json();
      setPosts((prev) => mergeUniquePosts(prev, data.items || [], false));
      setNextCursor(data.nextCursor);
      setHasMore(Boolean(data.hasMore));
      if (typeof data.total === 'number') setTotal(data.total);
      if (data.latestTimestamp > latestTsRef.current) {
        setLatestTimestamp(data.latestTimestamp);
      }
    } catch (err) {
      console.error('[Feed] Load more failed:', err);
      setLoadError('Failed to load more posts. Tap to retry.');
    } finally {
      setIsLoadingMore(false);
      isFetchingRef.current = false;
    }
  }, [buildApiUrl, hasMore, nextCursor, isRefreshingList]);

  // IntersectionObserver for automatic infinite scrolling
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || loadError) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadMore();
        }
      },
      { rootMargin: '420px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loadMore, loadError]);

  // Gentle check for upcoming/new posts published after initial load
  useEffect(() => {
    const checkForNewPosts = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (latestTsRef.current <= 0) return;
      try {
        const res = await fetch(buildApiUrl({ since: latestTsRef.current }), { cache: 'no-store' });
        if (!res.ok) return;
        const data: FeedPageResponse = await res.json();
        const incoming = data.items || [];
        if (incoming.length === 0) return;
        const existingKeys = new Set(postsRef.current.map(postKey));
        const trulyNew = incoming.filter((item) => !existingKeys.has(postKey(item)));
        if (trulyNew.length > 0) {
          setPendingNewPosts((prevPending) => mergeUniquePosts(prevPending, trulyNew, true));
        }
      } catch {
        // Silent background check
      }
    };

    const interval = setInterval(checkForNewPosts, 5 * 60_000);
    window.addEventListener('focus', checkForNewPosts);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', checkForNewPosts);
    };
  }, [buildApiUrl]);

  // Scroll to deep-linked post if present
  useEffect(() => {
    if (!highlightedPostId) return;
    const el = document.getElementById(`feed-post-${highlightedPostId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightedPostId]);

  const handleShowNewPosts = () => {
    if (pendingNewPosts.length === 0) return;
    setPosts((prev) => mergeUniquePosts(prev, pendingNewPosts, true));
    const maxTs = Math.max(...pendingNewPosts.map((p) => p.createdAt), latestTimestamp);
    setLatestTimestamp(maxTs);
    setTotal((prev) => prev + pendingNewPosts.length);
    setPendingNewPosts([]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCopyShareLink = async (post: FeedPost) => {
    const shareUrl = `${window.location.origin}/feed?post=${encodeURIComponent(post.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      const k = postKey(post);
      setCopiedKey(k);
      setTimeout(() => {
        setCopiedKey((curr) => (curr === k ? null : curr));
      }, 2000);
    } catch {
      customAlert({ title: 'Copy Failed', message: shareUrl, variant: 'warning' });
    }
  };

  const handleDeletePost = async (post: FeedPost) => {
    const ok = await confirm({
      title: 'Delete this post?',
      message: 'This will permanently remove the post from your profile and the global feed.',
      confirmLabel: 'Delete',
      cancelLabel: 'Keep it',
      variant: 'danger',
    });
    if (!ok) return;

    try {
      const res = await fetch('/api/user/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', postId: post.id }),
      });
      if (!res.ok) throw new Error('Delete failed');
      setPosts((prev) => prev.filter((p) => postKey(p) !== postKey(post)));
      setTotal((prev) => Math.max(0, prev - 1));
    } catch {
      customAlert({
        title: 'Delete Failed',
        message: 'Could not delete the post. Please try again.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground font-sans antialiased transition-colors duration-300">
      <Header />

      {/* Floating New Posts Pill */}
      <AnimatePresence>
        {pendingNewPosts.length > 0 && (
          <motion.button
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            onClick={handleShowNewPosts}
            className="fixed top-20 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-4 py-2 rounded-full bg-foreground text-background text-xs font-semibold shadow-lg hover:opacity-90 transition-opacity cursor-pointer"
          >
            <ArrowUp className="w-3.5 h-3.5" />
            <span>
              {pendingNewPosts.length} new {pendingNewPosts.length === 1 ? 'post' : 'posts'}
            </span>
          </motion.button>
        )}
      </AnimatePresence>

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-12 pb-24 md:pb-16 space-y-6">
        {/* Heading */}
        <div className="flex items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-foreground">
              Feed
            </h1>
            <p className="text-sm sm:text-base text-muted">
              Latest posts, audio feasts, and updates from everyone on Supertime.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshFromStart()}
            disabled={isRefreshingList}
            className="shrink-0 p-2.5 rounded-full bg-surface border border-border text-muted hover:text-foreground hover:border-foreground/40 transition-all cursor-pointer disabled:opacity-50"
            title="Refresh feed"
            aria-label="Refresh feed"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshingList ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Onboarding CTA only if signed in without a claimed @username */}
        {viewer.isSignedIn && !viewer.username && (
          <Link
            href="/setup"
            className="block bg-surface border border-dashed border-border hover:border-foreground/40 rounded-2xl p-4 text-sm text-muted hover:text-foreground transition-colors"
          >
            Claim your @username to publish your own posts to the feed →
          </Link>
        )}

        {/* Search + Filter Controls */}
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search posts or @creators…"
              className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-surface border border-border text-sm text-foreground placeholder:text-muted outline-none focus:border-foreground transition-colors"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-foreground cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              {FILTER_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = filter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilter(opt.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                      active
                        ? 'bg-foreground text-background border-foreground'
                        : 'bg-surface text-muted border-border hover:text-foreground hover:border-foreground/40'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}

              {usernameFilter && (
                <button
                  type="button"
                  onClick={() => setUsernameFilter('')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold bg-foreground/10 text-foreground border border-border cursor-pointer hover:bg-foreground/15"
                >
                  <span>@{usernameFilter}</span>
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <span className="text-xs font-medium text-muted tabular-nums">
              {total} {total === 1 ? 'post' : 'posts'}
            </span>
          </div>
        </div>

        {/* Feed List */}
        {isRefreshingList && posts.length === 0 ? (
          <div className="space-y-4">
            <FeedCardSkeleton />
            <FeedCardSkeleton />
          </div>
        ) : posts.length === 0 && loadError ? (
          <div className="bg-surface border border-border rounded-2xl py-16 px-6 text-center space-y-3">
            <Layers className="w-8 h-8 text-amber-500 mx-auto opacity-80" />
            <h2 className="text-base font-semibold text-foreground">Unable to load feed</h2>
            <p className="text-sm text-muted max-w-md mx-auto">
              {loadError}
            </p>
            <button
              type="button"
              onClick={() => void refreshFromStart()}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-foreground text-background text-xs font-semibold hover:opacity-90 cursor-pointer"
            >
              Try again
            </button>
          </div>
        ) : posts.length === 0 ? (
          <div className="bg-surface border border-dashed border-border rounded-2xl py-16 px-6 text-center space-y-3">
            <Layers className="w-8 h-8 text-muted mx-auto opacity-50" />
            <h2 className="text-base font-semibold text-foreground">No posts found</h2>
            <p className="text-sm text-muted max-w-sm mx-auto">
              {activeQuery || filter !== 'all' || usernameFilter
                ? 'Try clearing your filters or searching for something else.'
                : 'Be the first to share something on Supertime.'}
            </p>
            {(activeQuery || filter !== 'all' || usernameFilter) && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setActiveQuery('');
                  setFilter('all');
                  setUsernameFilter('');
                }}
                className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-foreground text-background text-xs font-semibold hover:opacity-90 cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <div className={`divide-y divide-border/70 transition-opacity ${isRefreshingList ? 'opacity-60' : 'opacity-100'}`}>
            {posts.map((post) => {
              const key = postKey(post);
              const isHighlighted = highlightedPostId === post.id;
              const isExpanded = Boolean(expandedKeys[key]);
              const blocks = post.isLockedForViewer ? [] : parseFeedContentBlocks(post.content);
              const textBlocks = blocks.filter((b): b is { type: 'text'; text: string } => b.type === 'text');
              const combinedTextLength = textBlocks.reduce((acc, b) => acc + b.text.length, 0);
              const isLong = !post.isLockedForViewer && combinedTextLength > COLLAPSE_CHAR_THRESHOLD;

              // Collect & deduplicate all media (cover + inline images/videos) into one carousel
              const mediaItems: MediaCarouselItem[] = [];
              const seenUrls = new Set<string>();
              if (post.imageUrl && isSafeMediaUrl(post.imageUrl)) {
                seenUrls.add(post.imageUrl);
                mediaItems.push({ type: 'image', url: post.imageUrl, alt: post.title });
              }
              for (const b of blocks) {
                if (b.type === 'text') continue;
                if (seenUrls.has(b.url)) continue;
                seenUrls.add(b.url);
                mediaItems.push(b);
              }

              const hasContentSurface =
                Boolean(post.title && post.title !== 'Untitled post') ||
                Boolean(post.audioUrl && isSafeMediaUrl(post.audioUrl)) ||
                post.isLockedForViewer ||
                textBlocks.length > 0;

              return (
                <article
                  key={key}
                  id={`feed-post-${post.id}`}
                  className={`py-6 first:pt-2 last:pb-4 space-y-3 transition-all ${
                    isHighlighted ? 'bg-surface/40 -mx-2 px-2 rounded-2xl' : ''
                  }`}
                >
                  {/* Author Header (sits directly on background) */}
                  <div className="px-1 flex items-center justify-between gap-3">
                    <Link
                      href={`/${post.author.username}`}
                      className="flex items-center gap-3 min-w-0 group"
                    >
                      <div className="w-10 h-10 rounded-full overflow-hidden shrink-0 bg-surface">
                        <LaughsAvatar
                          src={post.author.profileImage}
                          seed={post.author.username}
                          alt={post.author.displayName}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 leading-tight">
                        <div className="flex items-center gap-1">
                          <span className="text-sm font-semibold text-foreground truncate group-hover:underline underline-offset-4">
                            {post.author.displayName}
                          </span>
                          {post.author.isVerified && (
                            <BadgeCheck className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-muted truncate">
                          <span>@{post.author.username}</span>
                          {post.createdAt > 0 && (
                            <>
                              <span>·</span>
                              <time
                                dateTime={new Date(post.createdAt).toISOString()}
                                suppressHydrationWarning
                              >
                                {formatRelativeTime(post.createdAt)}
                              </time>
                            </>
                          )}
                        </div>
                      </div>
                    </Link>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {post.expiresAt && !post.isPermanent && !post.imageExpired && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 tabular-nums"
                          title="Picture expires after 24 hours"
                          suppressHydrationWarning
                        >
                          <Clock className="w-3 h-3" /> {formatTimeRemaining(post.expiresAt)}
                        </span>
                      )}
                      {post.imageExpired && (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold bg-surface text-muted">
                          <Clock className="w-3 h-3" /> Photo expired
                        </span>
                      )}
                      {post.isLocked && (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400">
                          <Sparkles className="w-3 h-3" /> Exclusive
                        </span>
                      )}
                      {post.hasAudio && (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold bg-surface text-muted">
                          <Headphones className="w-3 h-3" /> Audio
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Surface ONLY around the content (title + audio + text / locked teaser) */}
                  {hasContentSurface && (
                    <div className="bg-surface rounded-2xl p-4 sm:p-5 space-y-3">
                      {post.title && post.title !== 'Untitled post' && (
                        <h2 className="text-lg sm:text-xl font-bold tracking-tight text-foreground leading-snug">
                          {post.title}
                        </h2>
                      )}

                      {post.audioUrl && isSafeMediaUrl(post.audioUrl) && (
                        <div className="space-y-1.5">
                          <audio
                            controls
                            controlsList="nodownload"
                            preload="none"
                            src={post.audioUrl}
                            className="w-full h-10 rounded-lg outline-none"
                            onTimeUpdate={(e) => {
                              if (post.isLockedForViewer && e.currentTarget.currentTime >= 60) {
                                e.currentTarget.pause();
                                e.currentTarget.currentTime = 60;
                              }
                            }}
                          />
                          {post.isLockedForViewer && (
                            <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                              Free preview limited to 60 seconds.
                            </p>
                          )}
                        </div>
                      )}

                      {post.isLockedForViewer ? (
                        <div className="rounded-xl bg-background/60 border border-border/60 p-4 space-y-3">
                          {post.previewText && (
                            <p className="text-sm text-muted leading-relaxed blur-[1.5px] select-none">
                              {post.previewText}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                            <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                              <Lock className="w-3.5 h-3.5 text-amber-500" />
                              <span>Inner Circle exclusive from @{post.author.username}</span>
                            </div>
                            <Link
                              href={`/${post.author.username}`}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-foreground text-background text-xs font-semibold hover:opacity-90 transition-opacity"
                            >
                              <span>Unlock on profile</span>
                              <ExternalLink className="w-3 h-3" />
                            </Link>
                          </div>
                        </div>
                      ) : textBlocks.length > 0 ? (
                        <div className="space-y-2.5">
                          <div
                            className={`space-y-3 ${
                              isLong && !isExpanded ? 'max-h-[240px] overflow-hidden relative' : ''
                            }`}
                          >
                            {textBlocks.map((block, bIdx) => (
                              <SafeTextBlock
                                key={`${key}-t-${bIdx}`}
                                text={block.text}
                                keyPrefix={`${key}-b-${bIdx}`}
                              />
                            ))}

                            {isLong && !isExpanded && (
                              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-surface to-transparent" />
                            )}
                          </div>

                          {isLong && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }))
                              }
                              className="text-xs font-semibold text-foreground hover:opacity-75 transition-opacity cursor-pointer"
                            >
                              {isExpanded ? 'Show less' : 'Read more'}
                            </button>
                          )}
                        </div>
                      ) : null}
                    </div>
                  )}

                  {/* Single Media or Swipeable Multi-Media Carousel (outside content surface) */}
                  {mediaItems.length > 0 && (
                    <MediaCarousel
                      items={mediaItems}
                      title={post.title}
                      isLockedForViewer={post.isLockedForViewer}
                    />
                  )}

                  {/* Footer Actions (sits directly on background) */}
                  <div className="px-1 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Link
                        href={`/${post.author.username}`}
                        className="text-xs font-medium text-muted hover:text-foreground transition-colors inline-flex items-center gap-1"
                      >
                        <span>Visit @{post.author.username}</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setUsernameFilter(post.author.username)}
                        className="text-xs font-medium text-muted hover:text-foreground transition-colors cursor-pointer"
                      >
                        More posts
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleCopyShareLink(post)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-muted hover:text-foreground hover:bg-surface transition-all cursor-pointer"
                        title="Copy link to post"
                      >
                        {copiedKey === key ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                            <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                          </>
                        ) : (
                          <>
                            <Share2 className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Share</span>
                          </>
                        )}
                      </button>

                      {post.isOwner && (
                        <button
                          type="button"
                          onClick={() => void handleDeletePost(post)}
                          className="p-1.5 rounded-lg text-muted hover:text-red-500 hover:bg-surface transition-all cursor-pointer"
                          title="Delete post"
                          aria-label="Delete post"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Loading Skeletons & Infinite Scroll Sentinel */}
        {isLoadingMore && (
          <div className="space-y-4">
            <FeedCardSkeleton />
            <FeedCardSkeleton />
          </div>
        )}

        {loadError && posts.length > 0 && (
          <div className="text-center py-4">
            <button
              type="button"
              onClick={() => (hasMore ? void loadMore() : void refreshFromStart())}
              className="px-4 py-2 rounded-xl bg-surface border border-border text-xs font-semibold text-foreground hover:border-foreground/50 transition-colors cursor-pointer"
            >
              {loadError}
            </button>
          </div>
        )}

        {hasMore && !loadError && (
          <div ref={sentinelRef} className="py-4 flex justify-center">
            <button
              type="button"
              onClick={() => void loadMore()}
              disabled={isLoadingMore}
              className="px-5 py-2.5 rounded-full bg-surface border border-border text-xs font-semibold text-muted hover:text-foreground hover:border-foreground/40 transition-all cursor-pointer disabled:opacity-50"
            >
              {isLoadingMore ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading more…
                </span>
              ) : (
                'Load more posts'
              )}
            </button>
          </div>
        )}

        {!hasMore && posts.length > 0 && (
          <div className="text-center py-8 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">
              You&apos;re all caught up
            </p>
            <p className="text-xs text-muted">
              New posts from creators and you will appear here automatically.
            </p>
          </div>
        )}
      </main>

      <Footer />
      {ConfirmDialog}
      {AlertDialog}
    </div>
  );
}
