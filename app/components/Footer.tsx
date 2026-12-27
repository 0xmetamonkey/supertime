'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import FeedbackWidget from './FeedbackWidget';
import { useLanguage, Language } from './LanguageContext';
import { SupertimeMark } from './SupertimeLogo';

const FOOTER_WORDS = ['fearless.', 'supertime.'] as const;

export default function Footer({
  className = "mt-24 py-8",
  showFearless = false,
}: {
  className?: string;
  showFearless?: boolean;
} = {}) {
  const [clicks, setClicks] = useState(0);
  const [showDao, setShowDao] = useState(false);
  const [wordIndex, setWordIndex] = useState(0);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const { language, setLanguage, t } = useLanguage();

  useEffect(() => {
    if (!showFearless) return;
    const interval = setInterval(() => {
      setWordIndex((prev) => (prev + 1) % FOOTER_WORDS.length);
    }, 3200);
    return () => clearInterval(interval);
  }, [showFearless]);

  const activeWord = FOOTER_WORDS[wordIndex];

  return (
    <footer className={`border-t border-border bg-surface text-foreground transition-colors duration-300 ${className}`}>
      {showFearless && (
        <div
          onClick={() => setWordIndex((prev) => (prev + 1) % FOOTER_WORDS.length)}
          className="w-full overflow-hidden pt-4 sm:pt-6 pb-6 sm:pb-8 select-none cursor-pointer"
        >
          <div className="w-full px-2 sm:px-4 flex items-baseline justify-center">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeWord}
                aria-label={`${activeWord} Supertime`}
                initial={{ opacity: 0, y: 18, filter: 'blur(4px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -18, filter: 'blur(4px)' }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="inline-flex items-baseline justify-center gap-[0.06em] font-sans font-bold tracking-[-0.045em] leading-[1.05] text-[15.5vw] sm:text-[16vw] text-foreground whitespace-nowrap"
              >
                <span>{activeWord}</span>
                <SupertimeMark
                  tight
                  optical
                  className="w-[0.86em] h-[0.72em] shrink-0 translate-y-[0.03em]"
                />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      )}

      <div className={`w-full px-6 sm:px-8 md:px-12 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs font-medium text-muted ${showFearless ? 'border-t border-border/60 pt-5' : ''}`}>
        <div className="flex items-center gap-4">
          <span>© 2026 Supertime</span>
          <select 
            value={language} 
            onChange={(e) => setLanguage(e.target.value as Language)}
            className="bg-transparent border-none text-muted hover:text-foreground outline-none cursor-pointer uppercase text-xs font-semibold appearance-none"
          >
            <option value="en" className="bg-background text-foreground">English</option>
            <option value="hi" className="bg-background text-foreground">हिंदी</option>
            <option value="es" className="bg-background text-foreground">Español</option>
            <option value="fr" className="bg-background text-foreground">Français</option>
            <option value="te" className="bg-background text-foreground">తెలుగు</option>
            <option value="ta" className="bg-background text-foreground">தமிழ்</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6">
          <Link href="/supertalk" className="hover:text-foreground transition-colors">Free Supertalk</Link>
          <Link href="/download" className="hover:text-foreground transition-colors">Download App</Link>
          <Link href="/feed" className="hover:text-foreground transition-colors">Feed</Link>
          <Link href="/explore" className="hover:text-foreground transition-colors">Explore</Link>
          <Link href="/#how-it-works" className="hover:text-foreground transition-colors">How It Works</Link>
          <Link href="/pricing" className="hover:text-foreground transition-colors">Pricing</Link>
          <Link href="/notes" className="hover:text-foreground transition-colors">Notes</Link>
          <Link href="/about" className="hover:text-foreground transition-colors">About</Link>
          <Link href="/roadmap" className="hover:text-foreground transition-colors">Roadmap</Link>
          <Link href="/privacy" className="hover:text-foreground transition-colors">Privacy</Link>
          <a href="mailto:support@supertime.wtf" className="hover:text-foreground transition-colors">Support</a>
          <FeedbackWidget />
          <button 
            onClick={() => {
              const newClicks = clicks + 1;
              setClicks(newClicks);
              
              if (newClicks >= 4) {
                setShowDao(true);
                if (timeoutRef.current) clearTimeout(timeoutRef.current);
              }
              
              if (newClicks === 1) {
                timeoutRef.current = setTimeout(() => { 
                  window.location.href = '/terms'; 
                }, 1000);
              }
            }}
            className="hover:text-foreground transition-colors"
          >
            Terms
          </button>
        </div>
      </div>
      
      {showDao && (
        <div className="fixed inset-0 z-[999] bg-black/90 backdrop-blur-xl flex items-center justify-center p-6" onClick={() => setShowDao(false)}>
          <div className="text-center space-y-6 max-w-2xl" onClick={e => e.stopPropagation()}>
            <div className="w-24 h-24 mx-auto border-4 border-dashed border-white/20 rounded-full animate-[spin_10s_linear_infinite] flex items-center justify-center">
              <span className="text-4xl">🏴‍☠️</span>
            </div>
            <h2 className="text-4xl font-black text-white tracking-widest uppercase glow-effect">The Supertime DAO</h2>
            <p className="text-white/70 font-mono text-sm leading-relaxed">
              We are a decentralized collective of artists, builders, and believers.<br/>
              The roadmap is written by the community. The assets belong to the artists.<br/>
              Soon, <Link href="/time-node" className="text-amber-300/90 underline decoration-dotted underline-offset-4 hover:text-amber-200">$TIME</Link> will not just be spent; it will be owned.
            </p>
            <button onClick={() => setShowDao(false)} className="mt-8 px-8 py-3 bg-white text-black font-bold uppercase tracking-widest text-xs hover:bg-gray-200 transition-colors">
              Return to Reality
            </button>
          </div>
        </div>
      )}
    </footer>
  );
}
