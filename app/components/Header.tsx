'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth, useUser, useClerk } from '@clerk/nextjs';
import { useTheme } from './ThemeProvider';
import {
  Sun,
  Moon,
  Compass,
  LayoutDashboard,
  Maximize,
  Minimize2,
  Menu,
  X,
  Search,
  ChevronDown,
  User,
  Zap,
  LogOut,
  MessageSquare,
  UserPlus,
  Download,
} from 'lucide-react';
import Link from 'next/link';
import SupertimeLogo from './SupertimeLogo';
import UpgradeModal from './UpgradeModal';
import WalletPill from './WalletPill';
import { useWallet } from './WalletContext';
import { getPlanDisplayLabel } from '@/app/lib/plans';

export default function Header() {
  const router = useRouter();
  const pathname = usePathname();
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const { signOut } = useClerk();
  const { theme, setTheme } = useTheme();
  const { plan, loaded: walletLoaded } = useWallet();
  const planLabel = getPlanDisplayLabel(plan);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activeMenu, setActiveMenu] = useState<{ kind: 'burger' | 'profile' | 'chats'; path: string } | null>(null);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const isBurgerMenuOpen = activeMenu?.kind === 'burger' && activeMenu.path === pathname;
  const isProfileMenuOpen = activeMenu?.kind === 'profile' && activeMenu.path === pathname;
  const isChatsOpen = activeMenu?.kind === 'chats' && activeMenu.path === pathname;

  const setIsBurgerMenuOpen = (open: boolean) => setActiveMenu(open ? { kind: 'burger', path: pathname } : null);
  const setIsProfileMenuOpen = (open: boolean) => setActiveMenu(open ? { kind: 'profile', path: pathname } : null);
  const setIsUpgradeOpen = (open: boolean) => {
    if (open) {
      setActiveMenu(null);
      setIsUpgradeModalOpen(true);
    } else {
      setIsUpgradeModalOpen(false);
    }
  };
  const setIsChatsOpen = (open: boolean) => setActiveMenu(open ? { kind: 'chats', path: pathname } : null);

  const [hasUnreadChats, setHasUnreadChats] = useState(false);
  const showUnreadDot = hasUnreadChats && pathname !== '/chat';

  const [conversations, setConversations] = useState<Array<{
    with: string;
    profileImage?: string;
    timestamp?: number;
    lastMessage?: string;
  }>>([]);
  const [chatsFetchedAt, setChatsFetchedAt] = useState<number>(0);
  const [isLoadingChats, setIsLoadingChats] = useState(false);
  const [isArtist, setIsArtist] = useState(false);

  const burgerMenuRef = useRef<HTMLDivElement | null>(null);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const chatsMenuRef = useRef<HTMLDivElement | null>(null);

  // Prefetch common routes once so header navigation reacts instantly
  useEffect(() => {
    router.prefetch('/explore');
    router.prefetch('/dashboard');
    router.prefetch('/studio');
    router.prefetch('/studio/invite-a-friend');
    router.prefetch('/supertalks');
  }, [router]);

  const loadRecentChats = () => {
    if (!isSignedIn) return;
    setHasUnreadChats(false);
    setIsLoadingChats(true);
    fetch('/api/chat/inbox')
      .then((res) => res.json())
      .then((data) => {
        setChatsFetchedAt(Date.now());
        if (data?.conversations) {
          setConversations(data.conversations.slice(0, 5));
        }
      })
      .catch((err) => console.error('Failed to load recent chats:', err))
      .finally(() => setIsLoadingChats(false));
  };

  // Check if the logged-in user is an artist so artist-only menu options stay hidden from non-artists
  useEffect(() => {
    if (!isSignedIn) return;

    let cancelled = false;
    fetch('/api/referral')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) {
          setIsArtist(Boolean(data?.isArtist) || Boolean(user?.username));
        }
      })
      .catch(() => {
        if (!cancelled) setIsArtist(Boolean(user?.username));
      });

    return () => {
      cancelled = true;
    };
  }, [isSignedIn, user?.username]);

  // Format relative timestamp
  const formatTimestamp = (ts?: number) => {
    if (!ts || !chatsFetchedAt) return '';
    const diff = Math.max(0, chatsFetchedAt - ts);
    if (diff < 60000) return 'now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h`;
    return `${Math.floor(diff / 86400000)}d`;
  };

  // Listen for global open upgrade event
  useEffect(() => {
    const handleOpenUpgrade = () => {
      setActiveMenu(null);
      setIsUpgradeModalOpen(true);
    };
    window.addEventListener('supertime:open-upgrade', handleOpenUpgrade);
    return () => window.removeEventListener('supertime:open-upgrade', handleOpenUpgrade);
  }, []);

  // Listen for unread chat events from GlobalChatListener
  useEffect(() => {
    const handleUnreadChat = () => {
      setHasUnreadChats(true);
    };
    window.addEventListener('supertime:unread-chat', handleUnreadChat);
    return () => {
      window.removeEventListener('supertime:unread-chat', handleUnreadChat);
    };
  }, []);

  // Click outside to close menus
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        !burgerMenuRef.current?.contains(target) &&
        !profileMenuRef.current?.contains(target) &&
        !chatsMenuRef.current?.contains(target)
      ) {
        setActiveMenu(null);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  const toggleFullscreen = () => {
    try {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else {
        if (document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
      }
    } catch (e) {
      console.warn('Fullscreen toggle error:', e);
    }
  };

  return (
    <>
      <header className="border-b border-border/50 py-2.5 bg-background/95 backdrop-blur-md sticky top-0 z-40">
        <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 md:px-8 flex flex-nowrap justify-between items-center gap-2 min-w-0">
          {/* Brand Logo */}
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/"
              className="flex items-center gap-2 group cursor-pointer select-none whitespace-nowrap shrink-0"
            >
              <div className="flex items-center justify-center translate-y-[3px] shrink-0">
                <SupertimeLogo size="md" variant="mark" className="group-hover:scale-105 active:scale-95 transition-transform" />
              </div>
              <div className="flex items-center gap-1 whitespace-nowrap">
                <span className="text-lg sm:text-xl font-bold tracking-tight text-foreground leading-none group-hover:opacity-90 whitespace-nowrap">
                  supertime.
                </span>
                <span className="text-[7.5px] font-bold uppercase tracking-wider bg-white/[0.08] text-muted-foreground px-1.5 py-[2px] rounded-full shrink-0">
                  Beta
                </span>
              </div>
            </Link>
          </div>

          {/* Right Controls Area */}
          <div className="flex items-center flex-nowrap gap-1.5 sm:gap-3 shrink-0">
            {/* Corner Search Button (signed-in users only) */}
            {isSignedIn && (
              <Link
                href="/explore"
                className="flex items-center gap-2 p-2 sm:px-3.5 sm:py-1.5 rounded-full bg-surface/80 hover:bg-surface border border-border/80 text-xs font-medium text-muted hover:text-foreground transition-all cursor-pointer shadow-2xs group whitespace-nowrap shrink-0"
                title="Search artists"
                aria-label="Search artists"
              >
                <Search className="w-3.5 h-3.5 text-muted group-hover:text-foreground transition-colors shrink-0" />
                <span className="hidden sm:inline">Search artists...</span>
              </Link>
            )}

            {/* Permanent Wallet & Currency Pill (signed-in users only) */}
            {isSignedIn && <WalletPill />}

            {/* When Logged Out: Join + Burger Menu */}
            {!isSignedIn ? (
              <>
                <div className="hidden sm:flex items-center gap-1.5">
                  <button
                    onClick={() => router.push('/sign-in?forceRedirectUrl=/dashboard')}
                    className="px-3 py-1.5 text-xs font-semibold text-muted hover:text-foreground hover:bg-surface rounded-full transition-all cursor-pointer whitespace-nowrap"
                  >
                    Sign in
                  </button>
                  <button
                    onClick={() => router.push('/sign-up?forceRedirectUrl=/setup')}
                    className="bg-foreground text-background hover:opacity-90 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer shadow-xs whitespace-nowrap flex items-center gap-1 active:scale-95"
                  >
                    <span>Join</span>
                  </button>
                </div>

                {/* Burger Menu Button on the side */}
                <div className="relative" ref={burgerMenuRef}>
                  <button
                    onClick={() => setIsBurgerMenuOpen(!isBurgerMenuOpen)}
                    className="p-2 rounded-full hover:bg-surface text-muted hover:text-foreground border border-border/70 hover:border-foreground/30 transition-all cursor-pointer active:scale-95 shadow-2xs"
                    title="Menu"
                    aria-label="Toggle navigation menu"
                  >
                    {isBurgerMenuOpen ? (
                      <X className="w-4 h-4 text-foreground" />
                    ) : (
                      <Menu className="w-4 h-4 text-foreground" />
                    )}
                  </button>

                  {/* Burger Menu Dropdown */}
                  {isBurgerMenuOpen && (
                    <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-surface/95 backdrop-blur-2xl border border-border shadow-2xl p-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150 space-y-1">
                      <Link
                        href="/#how-it-works"
                        onClick={() => setIsBurgerMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors"
                      >
                        <Compass className="w-4 h-4 text-muted" />
                        <span>How It Works</span>
                      </Link>

                      <Link
                        href="/download"
                        onClick={() => setIsBurgerMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors"
                      >
                        <Download className="w-4 h-4 text-muted" />
                        <span>Download App</span>
                      </Link>

                      <button
                        type="button"
                        onClick={() => {
                          setIsBurgerMenuOpen(false);
                          setIsUpgradeOpen(true);
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors cursor-pointer text-left"
                      >
                        <Zap className="w-4 h-4 text-muted" strokeWidth={1.5} />
                        <span>Upgrade</span>
                      </button>

                      <div className="border-t border-border/50 my-1" />

                      <button
                        type="button"
                        onClick={() => setTheme(theme === 'dark' ? 'parchment' : theme === 'parchment' ? 'light' : 'dark')}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors cursor-pointer text-left"
                      >
                        <span className="flex items-center gap-2.5">
                          {theme === 'dark' ? (
                            <Sun className="w-4 h-4 text-muted" />
                          ) : theme === 'parchment' ? (
                            <span className="w-4 h-4 rounded-full border border-border bg-[#F1EBDD] flex items-center justify-center">
                              <span className="w-1.5 h-1.5 rounded-full bg-foreground" />
                            </span>
                          ) : (
                            <Moon className="w-4 h-4 text-muted" />
                          )}
                          <span>Theme</span>
                        </span>
                        <span className="text-[10px] text-muted capitalize">{theme}</span>
                      </button>

                      <button
                        type="button"
                        onClick={toggleFullscreen}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors cursor-pointer text-left"
                      >
                        <span className="flex items-center gap-2.5">
                          {isFullscreen ? <Minimize2 className="w-4 h-4 text-muted" /> : <Maximize className="w-4 h-4 text-muted" />}
                          <span>Fullscreen</span>
                        </span>
                      </button>

                      <div className="border-t border-border/50 my-1 sm:hidden" />

                      <div className="pt-1 flex flex-col gap-1 sm:hidden">
                        <button
                          onClick={() => {
                            setIsBurgerMenuOpen(false);
                            router.push('/sign-in?forceRedirectUrl=/dashboard');
                          }}
                          className="w-full text-center py-2 rounded-xl text-xs font-semibold text-muted hover:text-foreground hover:bg-background"
                        >
                          Sign in
                        </button>
                        <button
                          onClick={() => {
                            setIsBurgerMenuOpen(false);
                            router.push('/sign-up?forceRedirectUrl=/setup');
                          }}
                          className="w-full text-center py-2 rounded-xl text-xs font-bold bg-foreground text-background"
                        >
                          Join Supertime
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                {/* Plan / Upgrade Modal Trigger */}
                <button
                  type="button"
                  onClick={() => setIsUpgradeOpen(!isUpgradeModalOpen)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border transition-all cursor-pointer shadow-2xs group shrink-0 ${
                    isUpgradeModalOpen
                      ? 'border-foreground text-foreground bg-surface'
                      : 'bg-surface/80 hover:bg-surface border-border/80 text-muted hover:text-foreground'
                  }`}
                  title={walletLoaded ? `Current plan: ${planLabel}` : 'Plan & Upgrade'}
                  aria-label={walletLoaded ? `Current plan: ${planLabel}` : 'Upgrade options'}
                >
                  <Zap className="w-3.5 h-3.5 text-muted group-hover:text-foreground transition-colors" strokeWidth={1.5} />
                  {walletLoaded && (
                    <span className="hidden sm:inline text-[11px] font-semibold text-foreground">
                      {plan === 'free' || !plan ? 'Free' : planLabel}
                    </span>
                  )}
                </button>

                {/* Chats Dropdown */}
                <div className="relative" ref={chatsMenuRef}>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !isChatsOpen;
                      setIsChatsOpen(next);
                      if (next) loadRecentChats();
                    }}
                    className={`relative flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full border transition-all cursor-pointer shadow-2xs group ${
                      isChatsOpen
                        ? 'border-foreground text-foreground bg-surface'
                        : 'border-border/80 bg-surface/80 hover:bg-surface text-muted hover:text-foreground'
                    }`}
                    title="Chats"
                    aria-label="Toggle chats menu"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-muted group-hover:text-foreground transition-colors" strokeWidth={1.5} />
                    <span className="text-xs font-medium hidden sm:inline">Chats</span>
                    {showUnreadDot && (
                      <span className="w-1.5 h-1.5 rounded-full bg-foreground animate-pulse" />
                    )}
                  </button>

                  {/* Chats Dropdown Panel */}
                  {isChatsOpen && (
                    <div className="absolute right-0 mt-2 w-[88vw] sm:w-80 rounded-2xl bg-surface/95 backdrop-blur-2xl border border-border shadow-2xl p-2.5 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                      {/* Header */}
                      <div className="flex items-center justify-between px-2 py-1 pb-2 border-b border-border/50 mb-1.5">
                        <span className="font-semibold text-xs text-foreground">Recent Chats</span>
                        <Link
                          href="/chat"
                          onClick={() => setIsChatsOpen(false)}
                          className="text-[11px] text-muted hover:text-foreground transition-colors font-medium"
                        >
                          Open Inbox →
                        </Link>
                      </div>

                      {/* Content */}
                      <div className="space-y-0.5 max-h-64 overflow-y-auto">
                        {isLoadingChats ? (
                          <div className="py-6 text-center text-xs text-muted">
                            Loading chats...
                          </div>
                        ) : conversations.length > 0 ? (
                          conversations.map((conv) => (
                            <div
                              key={conv.with}
                              onClick={() => {
                                setIsChatsOpen(false);
                                router.push(`/dashboard?tab=inbox&to=${encodeURIComponent(conv.with)}`);
                              }}
                              className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-background transition-colors cursor-pointer group text-left"
                            >
                              <div className="w-7 h-7 rounded-full overflow-hidden bg-background border border-border shrink-0 flex items-center justify-center text-[10px] font-bold text-foreground">
                                {conv.profileImage ? (
                                  <img src={conv.profileImage} alt={conv.with} className="w-full h-full object-cover" />
                                ) : (
                                  conv.with.charAt(0).toUpperCase()
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-1">
                                  <p className="text-xs font-semibold text-foreground truncate">
                                    {conv.with}
                                  </p>
                                  <span className="text-[10px] text-muted shrink-0">
                                    {formatTimestamp(conv.timestamp)}
                                  </span>
                                </div>
                                <p className="text-[11px] text-muted truncate">
                                  {conv.lastMessage || 'Sent an attachment'}
                                </p>
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="py-6 text-center space-y-1">
                            <p className="text-xs font-medium text-foreground">No messages yet</p>
                            <p className="text-[11px] text-muted">
                              Start a chat from an artist profile or Supertalks.
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Footer */}
                      <div className="pt-2 border-t border-border/50 mt-1">
                        <Link
                          href="/chat"
                          onClick={() => setIsChatsOpen(false)}
                          className="block text-center py-1.5 text-xs font-medium text-muted hover:text-foreground hover:bg-background rounded-lg transition-colors"
                        >
                          View all conversations
                        </Link>
                      </div>
                    </div>
                  )}
                </div>

                {/* When Logged In: Artist Profile Picture with Dropdown Menu */}
                <div className="relative" ref={profileMenuRef}>
                  <button
                    type="button"
                    onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                    className="flex items-center gap-1.5 p-0.5 rounded-full hover:ring-2 hover:ring-foreground/25 transition-all cursor-pointer select-none"
                    title="Artist account menu"
                    aria-label="Open artist profile menu"
                  >
                    <div className="w-8 h-8 rounded-full overflow-hidden bg-surface border border-border shrink-0 shadow-xs">
                      {user?.imageUrl ? (
                        <img src={user.imageUrl} alt={user.fullName || 'Artist'} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full bg-surface text-foreground flex items-center justify-center font-bold text-xs">
                          {(user?.firstName || 'A').charAt(0)}
                        </div>
                      )}
                    </div>
                    <ChevronDown className={`w-3.5 h-3.5 text-muted transition-transform duration-200 ${isProfileMenuOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {/* Profile Dropdown Menu */}
                  {isProfileMenuOpen && (
                    <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-surface/95 backdrop-blur-2xl border border-border shadow-2xl p-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150 space-y-1">
                      {/* Artist Header Info */}
                      <div className="px-3 py-2 border-b border-border/50 mb-1">
                        <p className="text-xs font-bold text-foreground truncate">
                          {user?.fullName || user?.firstName || 'Artist'}
                        </p>
                        <p className="text-[11px] text-muted truncate">
                          {user?.primaryEmailAddress?.emailAddress}
                        </p>
                        <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                          <span className="inline-block text-[9px] font-semibold uppercase tracking-wider text-muted bg-background border border-border px-1.5 py-0.5 rounded">
                            {isArtist ? 'Artist Account' : 'Member Account'}
                          </span>
                          {walletLoaded && (
                            <span
                              className={`inline-block text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border ${
                                plan === 'pro_plus' || plan === 'enterprise'
                                  ? 'bg-foreground text-background border-foreground'
                                  : plan === 'pro'
                                  ? 'bg-background text-foreground border-foreground/40'
                                  : 'bg-background text-muted border-border'
                              }`}
                            >
                              {planLabel}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Artist Studio / Dashboard */}
                      <Link
                        href="/dashboard"
                        onClick={() => setIsProfileMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors"
                      >
                        <LayoutDashboard className="w-4 h-4 text-muted" />
                        <span>Artist Studio / Dashboard</span>
                      </Link>

                      {/* Chats / Inbox */}
                      <Link
                        href="/chat"
                        onClick={() => setIsProfileMenuOpen(false)}
                        className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors"
                      >
                        <span className="flex items-center gap-2.5">
                          <MessageSquare className="w-4 h-4 text-muted" />
                          <span>Chats / Inbox</span>
                        </span>
                        {showUnreadDot && (
                          <span className="w-2 h-2 rounded-full bg-foreground animate-pulse" />
                        )}
                      </Link>

                      {user?.username && (
                        <Link
                          href={`/${user.username}`}
                          onClick={() => setIsProfileMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors"
                        >
                          <User className="w-4 h-4 text-muted" />
                          <span>View Public Profile</span>
                        </Link>
                      )}

                      {isArtist && (
                        <Link
                          href="/studio/invite-a-friend"
                          onClick={() => setIsProfileMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors"
                        >
                          <UserPlus className="w-4 h-4 text-muted" strokeWidth={1.5} />
                          <span>Invite a Friend</span>
                        </Link>
                      )}

                      <div className="border-t border-border/50 my-1" />

                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileMenuOpen(false);
                          setIsUpgradeOpen(true);
                        }}
                        className="w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors cursor-pointer text-left"
                      >
                        <span className="flex items-center gap-2.5">
                          <Zap className="w-4 h-4 text-muted" strokeWidth={1.5} />
                          <span>{plan && plan !== 'free' ? 'Plan' : 'Upgrade Plan'}</span>
                        </span>
                        {walletLoaded && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border border-border bg-background text-foreground">
                            {planLabel}
                          </span>
                        )}
                      </button>

                      <Link
                        href="/#how-it-works"
                        onClick={() => setIsProfileMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors"
                      >
                        <Compass className="w-4 h-4 text-muted" />
                        <span>How It Works</span>
                      </Link>

                      <div className="border-t border-border/50 my-1" />

                      {/* Theme & Fullscreen */}
                      <button
                        type="button"
                        onClick={() => setTheme(theme === 'dark' ? 'parchment' : theme === 'parchment' ? 'light' : 'dark')}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors cursor-pointer text-left"
                      >
                        <span className="flex items-center gap-2.5">
                          {theme === 'dark' ? (
                            <Sun className="w-4 h-4 text-muted" />
                          ) : theme === 'parchment' ? (
                            <span className="w-4 h-4 rounded-full border border-border bg-[#F1EBDD] flex items-center justify-center">
                              <span className="w-1.5 h-1.5 rounded-full bg-foreground" />
                            </span>
                          ) : (
                            <Moon className="w-4 h-4 text-muted" />
                          )}
                          <span>Theme</span>
                        </span>
                        <span className="text-[10px] text-muted capitalize">{theme}</span>
                      </button>

                      <button
                        type="button"
                        onClick={toggleFullscreen}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors cursor-pointer text-left"
                      >
                        <span className="flex items-center gap-2.5">
                          {isFullscreen ? <Minimize2 className="w-4 h-4 text-muted" /> : <Maximize className="w-4 h-4 text-muted" />}
                          <span>Fullscreen</span>
                        </span>
                      </button>

                      <div className="border-t border-border/50 my-1" />

                      <button
                        type="button"
                        onClick={() => signOut(() => router.push('/'))}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-muted hover:text-foreground hover:bg-background transition-colors cursor-pointer text-left"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Sign out</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <UpgradeModal isOpen={isUpgradeModalOpen} onClose={() => setIsUpgradeModalOpen(false)} />
    </>
  );
}
