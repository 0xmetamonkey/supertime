/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars, react-hooks/exhaustive-deps, @next/next/no-img-element */
'use client';

import React, { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Search, ArrowRight, Phone, Calendar, Heart } from 'lucide-react';
import { useUser } from "@clerk/nextjs";
import Header from '../components/Header';
import Footer from '../components/Footer';
import LaughsAvatar from '../components/LaughsAvatar';

export default function ExploreClient({ initialCreators = [] }: { initialCreators: any[] }) {
  const router = useRouter();
  const { isSignedIn } = useUser();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [onlyLiveFilter, setOnlyLiveFilter] = useState(false);

  // Hardcoded fallback creators if the database is fresh/empty (Laughs DPs only — no dummy stock photos)
  const mockCreators = [
    {
      name: "Ananya",
      role: "Writer",
      desc: "Sunday letters & life conversations",
      time: "30 min",
      price: "₹299",
      image: "",
      isReal: false
    },
    {
      name: "Kabir",
      role: "Musician",
      desc: "Music, process and everything in between",
      time: "45 min",
      price: "₹399",
      image: "",
      isReal: false
    },
    {
      name: "Mei",
      role: "Artist",
      desc: "Show your work sessions",
      time: "30 min",
      price: "₹299",
      image: "",
      isReal: false
    },
    {
      name: "Arjun",
      role: "Filmmaker",
      desc: "Script notes & story discussions",
      time: "45 min",
      price: "₹399",
      image: "",
      isReal: false
    }
  ];

  // Categories based on standard creator roles
  const categories = ['All', 'Writers', 'Musicians', 'Artists', 'Filmmakers', 'Other'];

  // Use only real registered creators from Redis so visitors never book phantom profiles
  const allCreators = useMemo(() => {
    return [...initialCreators];
  }, [initialCreators]);

  // Helper to determine if a creator is currently live/online for direct calling
  const isCreatorLive = (creator: any) => {
    return Boolean(
      creator.isLive ||
      creator.isOnline ||
      creator.status === 'live' ||
      creator.status === 'online'
    );
  };

  // Filter creators based on category & search query
  const filteredCreators = useMemo(() => {
    return allCreators.filter(creator => {
      // 1. Live-only filter
      if (onlyLiveFilter && !isCreatorLive(creator)) return false;

      // 2. Category Filter
      if (activeCategory !== 'All') {
        const role = (creator.role || '').toLowerCase();
        if (activeCategory === 'Writers' && !role.includes('writer') && !role.includes('author') && !role.includes('poet')) return false;
        if (activeCategory === 'Musicians' && !role.includes('musician') && !role.includes('singer') && !role.includes('producer') && !role.includes('composer')) return false;
        if (activeCategory === 'Artists' && !role.includes('artist') && !role.includes('designer') && !role.includes('painter') && !role.includes('illustrator')) return false;
        if (activeCategory === 'Filmmakers' && !role.includes('filmmaker') && !role.includes('director') && !role.includes('video')) return false;
        if (activeCategory === 'Other') {
          const matchedStandard = role.includes('writer') || role.includes('author') || role.includes('poet') ||
                                  role.includes('musician') || role.includes('singer') || role.includes('producer') ||
                                  role.includes('artist') || role.includes('designer') || role.includes('painter') ||
                                  role.includes('filmmaker') || role.includes('director');
          if (matchedStandard) return false;
        }
      }

      // 3. Search Query Filter
      if (searchQuery.trim() !== '') {
        const query = searchQuery.toLowerCase();
        const matchesName = (creator.name || '').toLowerCase().includes(query);
        const matchesRole = (creator.role || '').toLowerCase().includes(query);
        const matchesDesc = (creator.desc || '').toLowerCase().includes(query);
        return matchesName || matchesRole || matchesDesc;
      }

      return true;
    });
  }, [allCreators, activeCategory, searchQuery, onlyLiveFilter]);

  const liveCreators = useMemo(
    () => filteredCreators.filter(isCreatorLive),
    [filteredCreators]
  );

  const prebookCreators = useMemo(
    () => filteredCreators.filter(c => !isCreatorLive(c)),
    [filteredCreators]
  );

  return (
    <div className="min-h-screen bg-background text-foreground font-sans selection:bg-foreground selection:text-background antialiased transition-colors duration-300">
      {/* Top Header Navigation */}
      <Header />

      {/* Main Content */}
      <main className="w-full max-w-7xl mx-auto px-4 sm:px-8 md:px-12 pt-4 pb-28 md:py-8 space-y-6">
        {/* Compact 2-Line Header: Search + Live Filter (Line 1) & Categories (Line 2) */}
        <div className="w-full space-y-2.5">
          <div className="flex items-center gap-2 w-full">
            <div className="relative flex-1">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted">
                <Search className="w-4 h-4" />
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search artists, roles, or vibe..."
                className="w-full pl-10 pr-4 py-2.5 bg-surface border border-border rounded-xl outline-none text-foreground font-medium text-sm shadow-sm hover:border-foreground focus:border-foreground transition-all"
              />
            </div>

            <button
              onClick={() => setOnlyLiveFilter(prev => !prev)}
              aria-pressed={onlyLiveFilter}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border transition-all ${
                onlyLiveFilter
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/50'
                  : 'bg-surface text-foreground border-border hover:border-foreground'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${onlyLiveFilter ? 'bg-emerald-500 animate-pulse' : 'bg-emerald-500/70'}`} />
              <span>Live</span>
              <span className="text-[11px] opacity-75">({liveCreators.length})</span>
            </button>
          </div>

          <div className="w-full flex gap-2 overflow-x-auto pb-1 no-scrollbar sm:flex-wrap">
            {categories.map((category) => (
              <button
                key={category}
                onClick={() => setActiveCategory(category)}
                className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold transition-all border ${
                  activeCategory === category
                    ? 'bg-foreground text-background border-foreground'
                    : 'bg-surface text-muted border-border hover:border-foreground hover:text-foreground'
                }`}
              >
                {category}
              </button>
            ))}
          </div>
        </div>

        {/* Empty State */}
        {filteredCreators.length === 0 ? (
          <div className="text-center py-14 bg-surface border border-border rounded-2xl p-6 sm:p-8 max-w-xl mx-auto space-y-4 shadow-sm">
            <h3 className="text-lg sm:text-xl font-bold text-foreground">No humans found</h3>
            <p className="text-sm text-muted leading-relaxed">
              We couldn&apos;t find any artist matching {searchQuery ? `"${searchQuery}"` : 'your filters'} under &quot;{activeCategory}&quot;.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              {onlyLiveFilter && (
                <button
                  onClick={() => setOnlyLiveFilter(false)}
                  className="inline-flex items-center gap-1.5 bg-surface border border-border text-foreground font-semibold px-4 py-2.5 rounded-xl hover:border-foreground transition-all text-sm"
                >
                  Show Prebook Artists
                </button>
              )}
              {searchQuery && (
                <button
                  onClick={() => router.push(`/?claim=${searchQuery}`)}
                  className="inline-flex items-center gap-1.5 bg-foreground text-background font-semibold px-5 py-2.5 rounded-xl hover:opacity-95 transition-all text-sm"
                >
                  Claim name {searchQuery.toLowerCase().replace(/[^a-z0-9_]/g, '')} <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-10">
            {/* Live Now Section */}
            <section className="space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                  </span>
                  <h2 className="text-base sm:text-xl font-semibold tracking-tight text-foreground">
                    Live Now
                  </h2>
                </div>
                <span className="text-xs font-medium text-muted">
                  {liveCreators.length} online
                </span>
              </div>

              {liveCreators.length > 0 ? (
                <div className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:gap-6 sm:overflow-visible">
                  {liveCreators.map((creator, i) => {
                    const handle = creator.username || creator.name.toLowerCase();
                    return (
                      <div
                        key={`live-${handle}-${i}`}
                        onClick={() => creator.isReal && router.push(`/${handle}`)}
                        className={`snap-start shrink-0 w-[74vw] max-w-[280px] sm:w-auto sm:max-w-none flex flex-col justify-between p-3 rounded-2xl bg-surface border border-emerald-500/30 shadow-sm space-y-3 group ${
                          creator.isReal ? 'cursor-pointer hover:border-emerald-500/60' : ''
                        } transition-all`}
                      >
                        <div className="space-y-3">
                          <div className="aspect-[4/4] sm:aspect-[4/5] bg-zinc-100 dark:bg-zinc-900 rounded-xl overflow-hidden relative border border-border">
                            <LaughsAvatar
                              src={creator.image}
                              seed={handle}
                              alt={creator.name}
                              variant="card"
                              className="w-full h-full object-cover grayscale contrast-[1.05] group-hover:scale-[1.03] transition-transform duration-500 ease-out"
                            />
                            <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/75 backdrop-blur-md text-white text-[11px] font-semibold">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                              LIVE
                            </div>
                          </div>

                          <div className="space-y-1 px-0.5">
                            <div className="flex justify-between items-baseline gap-2">
                              <span className="font-semibold text-base sm:text-lg text-foreground truncate">
                                {creator.name}
                              </span>
                              <span className="text-muted text-xs sm:text-sm font-medium shrink-0">
                                {creator.role}
                              </span>
                            </div>
                            <p className="text-xs sm:text-sm text-muted line-clamp-2 leading-relaxed">
                              {creator.desc}
                            </p>
                          </div>
                        </div>

                        <div className="flex gap-2">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (creator.isReal) router.push(`/${handle}?call=true`);
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold transition-all active:scale-[0.98]"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            Instant Call
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (creator.isReal) router.push(`/${handle}?believer=true`);
                            }}
                            className="shrink-0 inline-flex items-center justify-center gap-1 py-2.5 px-3 rounded-xl bg-surface border border-border hover:border-foreground text-foreground text-xs font-semibold transition-all active:scale-[0.98]"
                            title="Become a Believer"
                          >
                            <Heart className="w-3.5 h-3.5" />
                            <span>Believer</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-border bg-surface/50 p-5 text-center space-y-1.5">
                  <p className="text-sm font-medium text-foreground">No artists are live right this second.</p>
                  <p className="text-xs text-muted">Prebook a session below and get notified when they come online.</p>
                </div>
              )}
            </section>

            {/* Prebook Section (Offline / Available to Book) */}
            {!onlyLiveFilter && (
              <section className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 sm:w-5 sm:h-5 text-muted" />
                    <h2 className="text-base sm:text-xl font-semibold tracking-tight text-foreground">
                      Prebook
                    </h2>
                  </div>
                  <span className="text-xs font-medium text-muted">
                    {prebookCreators.length} available
                  </span>
                </div>

                {prebookCreators.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-6">
                    {prebookCreators.map((creator, i) => {
                      const handle = creator.username || creator.name.toLowerCase();
                      return (
                        <div
                          key={`prebook-${handle}-${i}`}
                          onClick={() => creator.isReal && router.push(`/${handle}`)}
                          className={`flex flex-col justify-between p-2.5 sm:p-3 rounded-2xl bg-surface border border-border shadow-sm space-y-3 group ${
                            creator.isReal ? 'cursor-pointer hover:border-foreground/30' : ''
                          } transition-all`}
                        >
                          <div className="space-y-2.5">
                            <div className="aspect-[4/4] sm:aspect-[4/5] bg-zinc-100 dark:bg-zinc-900 rounded-xl overflow-hidden relative border border-border">
                              <LaughsAvatar
                                src={creator.image}
                                seed={handle}
                                alt={creator.name}
                                variant="card"
                                className="w-full h-full object-cover grayscale contrast-[1.05] group-hover:scale-[1.03] transition-transform duration-500 ease-out"
                              />
                              <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-background/85 backdrop-blur-md border border-border text-[10px] font-semibold text-muted">
                                Prebook
                              </div>
                            </div>

                            <div className="space-y-1 px-0.5">
                              <div className="flex justify-between items-baseline gap-1">
                                <span className="font-semibold text-sm sm:text-base text-foreground truncate">
                                  {creator.name}
                                </span>
                                <span className="text-muted text-[11px] sm:text-xs font-medium shrink-0">
                                  {creator.role}
                                </span>
                              </div>
                              <p className="text-xs text-muted line-clamp-2 leading-relaxed">
                                {creator.desc}
                              </p>
                            </div>
                          </div>

                          <div className="flex gap-1.5">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                if (creator.isReal) router.push(`/${handle}?book=true`);
                              }}
                              className="flex-1 inline-flex items-center justify-center gap-1 py-2 sm:py-2.5 px-2.5 rounded-xl bg-foreground text-background hover:opacity-90 text-xs font-semibold transition-all active:scale-[0.98]"
                            >
                              <Calendar className="w-3.5 h-3.5" />
                              <span>Prebook</span>
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                if (creator.isReal) router.push(`/${handle}?believer=true`);
                              }}
                              className="shrink-0 inline-flex items-center justify-center py-2 sm:py-2.5 px-2.5 rounded-xl bg-surface border border-border hover:border-foreground text-foreground text-xs font-semibold transition-all active:scale-[0.98]"
                              title="Become a Believer"
                            >
                              <Heart className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-muted">All matching artists are currently live above.</p>
                )}
              </section>
            )}
          </div>
        )}
      </main>

      {/* Footer */}
      <Footer />
    </div>
  );
}
