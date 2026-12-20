'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { Home, Rss, MessageSquare, LayoutDashboard } from 'lucide-react';
import { useAuth } from '@clerk/nextjs';
import ImagineButtonVisual from './ImagineButtonIcon';

function BottomNavContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isSignedIn } = useAuth();
  const [hasImagineDraft, setHasImagineDraft] = useState(false);

  useEffect(() => {
    router.prefetch('/');
    router.prefetch('/feed');
    router.prefetch('/dashboard');
    router.prefetch('/dashboard?tab=inbox');
  }, [router]);

  useEffect(() => {
    const onImagineState = (e: Event) => {
      const detail = (e as CustomEvent<{ hasActiveDraft?: boolean }>).detail;
      setHasImagineDraft(Boolean(detail?.hasActiveDraft));
    };
    window.addEventListener('supertime:imagine-state', onImagineState);
    return () => window.removeEventListener('supertime:imagine-state', onImagineState);
  }, []);

  const currentTab = searchParams?.get('tab');
  const chatTo = searchParams?.get('to');

  // Hide bottom nav on immersive fullscreen video / call screens OR active mobile chat view
  const isImmersiveMode =
    pathname?.startsWith('/admin') ||
    pathname?.startsWith('/roulette') ||
    pathname?.startsWith('/hourglass') ||
    pathname?.startsWith('/supertalks') ||
    pathname?.startsWith('/talktime') ||
    pathname?.startsWith('/studio/room') ||
    (pathname === '/dashboard' && currentTab === 'inbox' && Boolean(chatTo));

  if (isImmersiveMode) {
    return null;
  }
  const isHome = pathname === '/';
  const isFeed = pathname?.startsWith('/feed');
  const isInbox = (pathname === '/dashboard' && currentTab === 'inbox') || pathname === '/chat';
  const isStudio = pathname?.startsWith('/dashboard') && currentTab !== 'inbox';

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="fixed bottom-0 left-0 right-0 z-50 md:hidden pointer-events-none px-3 transition-all duration-300"
      style={{
        paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 10px)',
      }}
    >
      <div className="max-w-md mx-auto flex items-center gap-2.5 pointer-events-auto">
        <div className="flex-1 h-[60px] rounded-full bg-background/90 dark:bg-zinc-950/90 backdrop-blur-xl border border-border/60 shadow-[0_10px_32px_rgba(0,0,0,0.16)] px-1.5 flex items-center justify-around relative">
        {/* Tab 1: Home */}
        <button
          onClick={() => router.push('/')}
          className="flex flex-col items-center justify-center flex-1 h-full py-1 text-xs font-semibold transition-all relative group cursor-pointer active:scale-95 duration-150"
        >
          <div
            className={`p-1.5 rounded-full transition-colors ${
              isHome
                ? 'text-foreground bg-surface shadow-sm'
                : 'text-muted hover:text-foreground'
            }`}
          >
            <Home className="w-5 h-5" />
          </div>
          <span
            className={`text-[10px] mt-0.5 tracking-tight transition-colors ${
              isHome ? 'text-foreground font-bold' : 'text-muted'
            }`}
          >
            Home
          </span>
          {isHome && (
            <motion.div
              layoutId="bottom-nav-active-pill"
              className="absolute top-1 w-1 h-1 rounded-full bg-foreground"
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            />
          )}
        </button>

        {/* Tab 2: Feed */}
        <button
          onClick={() => router.push('/feed')}
          className="flex flex-col items-center justify-center flex-1 h-full py-1 text-xs font-semibold transition-all relative group cursor-pointer active:scale-95 duration-150"
        >
          <div
            className={`p-1.5 rounded-full transition-colors ${
              isFeed
                ? 'text-foreground bg-surface shadow-sm'
                : 'text-muted hover:text-foreground'
            }`}
          >
            <Rss className="w-5 h-5" />
          </div>
          <span
            className={`text-[10px] mt-0.5 tracking-tight transition-colors ${
              isFeed ? 'text-foreground font-bold' : 'text-muted'
            }`}
          >
            Feed
          </span>
          {isFeed && (
            <motion.div
              layoutId="bottom-nav-active-pill"
              className="absolute top-1 w-1 h-1 rounded-full bg-foreground"
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            />
          )}
        </button>

        {/* Tab 3: Inbox / Direct Messages */}
        <button
          onClick={() => {
            if (!isSignedIn) {
              router.push('/sign-in?forceRedirectUrl=/dashboard?tab=inbox');
            } else {
              router.push('/dashboard?tab=inbox');
            }
          }}
          className="flex flex-col items-center justify-center flex-1 h-full py-1 text-xs font-semibold transition-all relative group cursor-pointer active:scale-95 duration-150"
        >
          <div
            className={`p-1.5 rounded-full transition-colors ${
              isInbox
                ? 'text-foreground bg-surface shadow-sm'
                : 'text-muted hover:text-foreground'
            }`}
          >
            <MessageSquare className="w-5 h-5" />
          </div>
          <span
            className={`text-[10px] mt-0.5 tracking-tight transition-colors ${
              isInbox ? 'text-foreground font-bold' : 'text-muted'
            }`}
          >
            Inbox
          </span>
          {isInbox && (
            <motion.div
              layoutId="bottom-nav-active-pill"
              className="absolute top-1 w-1 h-1 rounded-full bg-foreground"
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            />
          )}
        </button>

        {/* Tab 3: Studio Dashboard / You */}
        <button
          onClick={() => {
            if (!isSignedIn) {
              router.push('/sign-in?forceRedirectUrl=/dashboard');
            } else {
              router.push('/dashboard');
            }
          }}
          className="flex flex-col items-center justify-center flex-1 h-full py-1 text-xs font-semibold transition-all relative group cursor-pointer active:scale-95 duration-150"
        >
          <div
            className={`p-1.5 rounded-full transition-colors ${
              isStudio
                ? 'text-foreground bg-surface shadow-sm'
                : 'text-muted hover:text-foreground'
            }`}
          >
            <LayoutDashboard className="w-5 h-5" />
          </div>
          <span
            className={`text-[10px] mt-0.5 tracking-tight transition-colors ${
              isStudio ? 'text-foreground font-bold' : 'text-muted'
            }`}
          >
            Studio
          </span>
          {isStudio && (
            <motion.div
              layoutId="bottom-nav-active-pill"
              className="absolute top-1 w-1 h-1 rounded-full bg-foreground"
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            />
          )}
        </button>
        </div>

        {/* Docked Mobile Black Rotated-× (+) Create Button */}
        {isSignedIn && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => window.dispatchEvent(new CustomEvent('supertime:toggle-imagine'))}
            aria-label="Create post or record"
            className="relative shrink-0 w-[60px] h-[60px] rounded-full bg-[#0A0A0C] border border-white/[0.18] shadow-[0_12px_30px_rgba(0,0,0,0.34),inset_0_1px_1px_rgba(255,255,255,0.14)] flex items-center justify-center cursor-pointer transition-all hover:border-white/35 group"
          >
            <ImagineButtonVisual markSize={28} hasActiveDraft={hasImagineDraft} />
          </motion.button>
        )}
      </div>
    </nav>
  );
}

export default function BottomNav() {
  return (
    <Suspense fallback={null}>
      <BottomNavContent />
    </Suspense>
  );
}
