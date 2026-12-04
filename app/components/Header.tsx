'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser, useClerk } from '@clerk/nextjs';
import { useTheme } from './ThemeProvider';
import {
  Sun,
  Moon,
  Compass,
  LayoutDashboard,
  ArrowRight,
  Maximize,
  Minimize2,
  ShieldCheck,
  Menu,
  X,
  Search,
  ChevronDown,
  User,
  Zap,
  Sparkles,
  LogOut,
  Calendar,
  HelpCircle,
  MessageSquare,
  Check,
  Wallet,
  PhoneMissed,
} from 'lucide-react';
import Link from 'next/link';
import SafetyModal from './SafetyModal';
import SupertimeLogo from './SupertimeLogo';
import { useAlertDialog } from './AlertDialog';
import { startPlanUpgrade, planSuccessMessage } from '@/app/lib/planCheckout';
import { PLAN_NAMES, PLAN_CATALOG, formatPlanPrice } from '@/app/lib/plans';
import WalletPill from './WalletPill';
import { useWallet } from './WalletContext';

export default function Header() {
  const router = useRouter();
  const pathname = usePathname();
  const { isSignedIn, user } = useUser();
  const { signOut, openSignIn } = useClerk();
  const { theme, setTheme } = useTheme();
  const { alert: customAlert, AlertDialog } = useAlertDialog();
  const { balance, loaded: walletLoaded, currency, formatCurrency } = useWallet();

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isSafetyOpen, setIsSafetyOpen] = useState(false);
  const [isBurgerMenuOpen, setIsBurgerMenuOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [hasUnreadChats, setHasUnreadChats] = useState(false);
  const [isUpgradeOpen, setIsUpgradeOpen] = useState(false);
  const [isChatsOpen, setIsChatsOpen] = useState(false);

  const [selectedUpgradePlan, setSelectedUpgradePlan] = useState<'pro' | 'pro_plus'>('pro_plus');
  const [billingCycle, setBillingCycle] = useState<'weekly' | 'monthly'>('monthly');
  const [isUpgrading, setIsUpgrading] = useState(false);

  const [conversations, setConversations] = useState<any[]>([]);
  const [isLoadingChats, setIsLoadingChats] = useState(false);

  const burgerMenuRef = useRef<HTMLDivElement | null>(null);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const upgradeMenuRef = useRef<HTMLDivElement | null>(null);
  const chatsMenuRef = useRef<HTMLDivElement | null>(null);

  // Fetch recent chats when chats dropdown opens or inbox updates
  useEffect(() => {
    if (!isSignedIn) return;
    const loadChats = () => {
      if (!isChatsOpen) return;
      setHasUnreadChats(false);
      setIsLoadingChats(true);
      fetch('/api/chat/inbox', { cache: 'no-store' })
        .then((res) => res.json())
        .then((data) => {
          if (data?.conversations) {
            setConversations(data.conversations.slice(0, 5));
          }
        })
        .catch((err) => console.error('Failed to load recent chats:', err))
        .finally(() => setIsLoadingChats(false));
    };
    loadChats();
    window.addEventListener('supertime:inbox-updated', loadChats);
    return () => window.removeEventListener('supertime:inbox-updated', loadChats);
  }, [isChatsOpen, isSignedIn]);

  const handleUpgradeSubmit = async () => {
    if (!isSignedIn) {
      setIsUpgradeOpen(false);
      openSignIn({ afterSignInUrl: pathname || '/', afterSignUpUrl: pathname || '/' });
      return;
    }

    setIsUpgrading(true);
    const result = await startPlanUpgrade({
      plan: selectedUpgradePlan,
      cycle: billingCycle,
      prefill: {
        email: user?.primaryEmailAddress?.emailAddress,
        name: user?.fullName || undefined,
      },
    });
    setIsUpgrading(false);

    if (result.status === 'paid') {
      setIsUpgradeOpen(false);
      // Let a live Supertalks session refresh its plan without dropping the call.
      window.dispatchEvent(new Event('supertime:plan-upgraded'));
      const msg = planSuccessMessage(result);
      await customAlert({ ...msg, variant: 'success' });
      const inCallFlow = pathname?.startsWith('/supertalks') || pathname?.startsWith('/roulette');
      if (!inCallFlow) window.location.reload();
    } else if (result.status === 'failed') {
      await customAlert({ title: 'Upgrade failed', message: result.error, variant: 'error' });
    }
  };

  // Format relative timestamp
  const formatTimestamp = (ts: number) => {
    if (!ts) return '';
    const now = Date.now();
    const diff = now - ts;
    if (diff < 60000) return 'now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h`;
    return `${Math.floor(diff / 86400000)}d`;
  };

  // Listen for global open upgrade event
  useEffect(() => {
    const handleOpenUpgrade = () => {
      setIsUpgradeOpen(true);
      setIsChatsOpen(false);
      setIsProfileMenuOpen(false);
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

  // Clear unread when viewing chat
  useEffect(() => {
    if (pathname === '/chat' || (pathname === '/dashboard' && typeof window !== 'undefined' && window.location.search.includes('tab=inbox'))) {
      setHasUnreadChats(false);
    }
  }, [pathname]);

  // Close menus on navigation
  useEffect(() => {
    setIsBurgerMenuOpen(false);
    setIsProfileMenuOpen(false);
    setIsUpgradeOpen(false);
    setIsChatsOpen(false);
  }, [pathname]);

  // Click outside to close menus
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (burgerMenuRef.current && !burgerMenuRef.current.contains(target)) {
        setIsBurgerMenuOpen(false);
      }
      if (profileMenuRef.current && !profileMenuRef.current.contains(target)) {
        setIsProfileMenuOpen(false);
      }
      if (upgradeMenuRef.current && !upgradeMenuRef.current.contains(target)) {
        setIsUpgradeOpen(false);
      }
      if (chatsMenuRef.current && !chatsMenuRef.current.contains(target)) {
        setIsChatsOpen(false);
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
      <header className="border-b border-border/50 py-3 bg-background/80 backdrop-blur-xl sticky top-0 z-40 transition-colors duration-300">
        <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 md:px-8 flex justify-between items-center">
          {/* Brand Logo */}
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex items-center gap-2.5 group cursor-pointer select-none"
            >
              <div className="flex items-center justify-center translate-y-[3.5px]">
                <SupertimeLogo size="md" variant="mark" className="group-hover:scale-105 active:scale-95 transition-transform" />
              </div>
              <div className="flex items-center gap-1">
                <span className="text-xl font-bold tracking-tight text-foreground leading-none group-hover:opacity-90">
                  supertime.
                </span>
                <span className="text-[7.5px] font-bold uppercase tracking-wider bg-white/[0.08] text-muted-foreground px-1.5 py-[2px] rounded-full">
                  Beta
                </span>
              </div>
            </Link>
          </div>

          {/* Right Controls Area */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Corner Search Button */}
            <Link
              href="/explore"
              className="flex items-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-full bg-surface/80 hover:bg-surface border border-border/80 text-xs font-medium text-muted hover:text-foreground transition-all cursor-pointer shadow-2xs group"
              title="Search artists"
              aria-label="Search artists"
            >
              <Search className="w-3.5 h-3.5 text-muted group-hover:text-foreground transition-colors" />
              <span className="hidden sm:inline">Search artists...</span>
              <span className="sm:hidden text-xs">Search</span>
            </Link>

            {/* Wallet & Currency Pill (all throughout) */}
            <WalletPill />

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
                    <ArrowRight className="w-3 h-3" />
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
                        <Compass className="w-4 h-4 text-cyan-500" />
                        <span>How It Works</span>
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

                      <Link
                        href="/supertalks"
                        onClick={() => setIsBurgerMenuOpen(false)}
                        className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors"
                      >
                        <span className="flex items-center gap-2.5">
                          <Zap className="w-4 h-4 text-amber-500" />
                          <span>⚡ Supertalks</span>
                        </span>
                        <span className="text-[10px] font-bold text-emerald-500">Live</span>
                      </Link>

                      <Link
                        href="/about"
                        onClick={() => setIsBurgerMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors"
                      >
                        <HelpCircle className="w-4 h-4 text-blue-500" />
                        <span>About</span>
                      </Link>

                      <Link
                        href="/roadmap"
                        onClick={() => setIsBurgerMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors"
                      >
                        <Calendar className="w-4 h-4 text-purple-500" />
                        <span>Roadmap</span>
                      </Link>

                      <div className="border-t border-border/50 my-1" />

                      <button
                        type="button"
                        onClick={() => {
                          setIsBurgerMenuOpen(false);
                          setIsSafetyOpen(true);
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors cursor-pointer text-left"
                      >
                        <ShieldCheck className="w-4 h-4 text-emerald-500" />
                        <span>Safety Guidelines</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors cursor-pointer text-left"
                      >
                        <span className="flex items-center gap-2.5">
                          {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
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
                          {isFullscreen ? <Minimize2 className="w-4 h-4 text-emerald-400" /> : <Maximize className="w-4 h-4 text-muted" />}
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
                {/* Upgrade Dropdown */}
                <div className="relative" ref={upgradeMenuRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setIsUpgradeOpen(!isUpgradeOpen);
                      setIsChatsOpen(false);
                      setIsProfileMenuOpen(false);
                    }}
                    className={`flex items-center justify-center p-2 rounded-full border transition-all cursor-pointer shadow-2xs group shrink-0 ${
                      isUpgradeOpen
                        ? 'border-foreground text-foreground bg-surface'
                        : 'bg-surface/80 hover:bg-surface border-border/80 text-muted hover:text-foreground'
                    }`}
                    title="Upgrade"
                    aria-label="Upgrade options"
                  >
                    <Zap className="w-3.5 h-3.5 text-muted group-hover:text-foreground transition-colors" strokeWidth={1.5} />
                  </button>

                  {/* Horizontal 2-Option Upgrade Dropdown */}
                  {isUpgradeOpen && (
                    <div className="absolute right-0 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 mt-2 w-[92vw] sm:w-[500px] rounded-2xl bg-surface/95 backdrop-blur-2xl border border-border shadow-2xl p-4 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                      {/* Dropdown Header & Cycle Switcher */}
                      <div className="pb-3 mb-3 border-b border-border/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left">
                        <div>
                          <h3 className="font-bold text-xs text-foreground uppercase tracking-wider">
                            Upgrade Plan
                          </h3>
                          <p className="text-[11px] text-muted mt-0.5">
                            Lower platform fees, priority queues & direct DMs
                          </p>
                        </div>

                        {/* Weekly vs Monthly Toggle */}
                        <div className="flex items-center p-0.5 rounded-lg bg-background border border-border shrink-0 self-start sm:self-auto text-[11px]">
                          <button
                            type="button"
                            onClick={() => setBillingCycle('weekly')}
                            className={`px-2 py-0.5 rounded-md font-semibold transition-all ${
                              billingCycle === 'weekly' ? 'bg-surface text-foreground shadow-2xs' : 'text-muted hover:text-foreground'
                            }`}
                          >
                            Weekly
                          </button>
                          <button
                            type="button"
                            onClick={() => setBillingCycle('monthly')}
                            className={`px-2 py-0.5 rounded-md font-semibold transition-all flex items-center gap-1 ${
                              billingCycle === 'monthly' ? 'bg-surface text-foreground shadow-2xs' : 'text-muted hover:text-foreground'
                            }`}
                          >
                            <span>Monthly</span>
                            <span className="text-[9px] text-muted font-normal">-25%</span>
                          </button>
                        </div>
                      </div>

                      {/* 2 Options in Horizontal Layout: Pro vs Pro Plus */}
                      <div className="grid grid-cols-2 gap-2.5 mb-3 text-left">
                        {/* Pro Option */}
                        <div
                          onClick={() => setSelectedUpgradePlan('pro')}
                          className={`p-3 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                            selectedUpgradePlan === 'pro'
                              ? 'border-foreground bg-foreground/[0.04]'
                              : 'border-border/70 hover:border-border bg-background/50'
                          }`}
                        >
                          <div>
                            <div className="flex justify-between items-center mb-1">
                              <span className="font-semibold text-xs text-foreground">Pro</span>
                              <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                                selectedUpgradePlan === 'pro' ? 'border-foreground bg-foreground text-background' : 'border-muted'
                              }`}>
                                {selectedUpgradePlan === 'pro' && <Check className="w-2 h-2 stroke-[3]" />}
                              </div>
                            </div>
                            <div className="text-sm font-bold text-foreground">
                              {currency === 'INR'
                                ? (billingCycle === 'weekly' ? '₹199' : '₹499')
                                : formatCurrency(PLAN_CATALOG.pro[billingCycle].amount)}
                              <span className="text-[10px] text-muted font-normal">{billingCycle === 'weekly' ? '/wk' : '/mo'}</span>
                            </div>
                            <div className="text-[10px] text-muted mt-0.5">
                              {billingCycle === 'weekly' ? 'Flexible weekly pass' : 'Billed monthly'}
                            </div>

                            <div className="space-y-1.5 text-[10px] text-muted mt-2.5 pt-2 border-t border-border/40">
                              <div className="flex items-center gap-1.5">
                                <Check className="w-2.5 h-2.5 text-foreground shrink-0" />
                                <span>15% fee (keep 85% vs 80%)</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Check className="w-2.5 h-2.5 text-foreground shrink-0" />
                                <span>Priority matching queue</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Check className="w-2.5 h-2.5 text-foreground shrink-0" />
                                <span>Direct DMs with any user</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Check className="w-2.5 h-2.5 text-foreground shrink-0" />
                                <span>500 call minutes / mo</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Check className="w-2.5 h-2.5 text-foreground shrink-0" />
                                <span>5 digital products</span>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Pro Plus Option */}
                        <div
                          onClick={() => setSelectedUpgradePlan('pro_plus')}
                          className={`p-3 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                            selectedUpgradePlan === 'pro_plus'
                              ? 'border-foreground bg-foreground/[0.04]'
                              : 'border-border/70 hover:border-border bg-background/50'
                          }`}
                        >
                          <div>
                            <div className="flex justify-between items-center mb-1">
                              <div className="flex items-center gap-1">
                                <span className="font-semibold text-xs text-foreground">Pro Plus</span>
                                <span className="text-[9px] font-medium bg-foreground/10 text-foreground px-1 py-0.2 rounded">
                                  VIP
                                </span>
                              </div>
                              <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                                selectedUpgradePlan === 'pro_plus' ? 'border-foreground bg-foreground text-background' : 'border-muted'
                              }`}>
                                {selectedUpgradePlan === 'pro_plus' && <Check className="w-2 h-2 stroke-[3]" />}
                              </div>
                            </div>
                            <div className="text-sm font-bold text-foreground">
                              {currency === 'INR'
                                ? (billingCycle === 'weekly' ? '₹349' : '₹899')
                                : formatCurrency(PLAN_CATALOG.pro_plus[billingCycle].amount)}
                              <span className="text-[10px] text-muted font-normal">{billingCycle === 'weekly' ? '/wk' : '/mo'}</span>
                            </div>
                            <div className="text-[10px] text-muted mt-0.5">
                              {billingCycle === 'weekly' ? 'Full VIP features' : 'Best value for artists'}
                            </div>

                            <div className="space-y-1.5 text-[10px] text-muted mt-2.5 pt-2 border-t border-border/40">
                              <div className="flex items-center gap-1.5">
                                <Check className="w-2.5 h-2.5 text-foreground shrink-0" />
                                <span>10% fee (keep 90% earnings)</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Check className="w-2.5 h-2.5 text-foreground shrink-0" />
                                <span>Top Queue Priority (Instant)</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Check className="w-2.5 h-2.5 text-foreground shrink-0" />
                                <span>1,500 call minutes / mo</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Check className="w-2.5 h-2.5 text-foreground shrink-0" />
                                <span>Unlimited products & highlights</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Check className="w-2.5 h-2.5 text-foreground shrink-0" />
                                <span>HD recordings (No watermark)</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Check className="w-2.5 h-2.5 text-foreground shrink-0" />
                                <span>Verified artist badge</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Action Button */}
                      <button
                        type="button"
                        onClick={handleUpgradeSubmit}
                        disabled={isUpgrading}
                        className="w-full py-2.5 px-4 rounded-xl bg-foreground text-background font-semibold text-xs hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer"
                      >
                        {isUpgrading
                          ? 'Opening secure payment…'
                          : `Continue with ${PLAN_NAMES[selectedUpgradePlan]} · ${formatPlanPrice(selectedUpgradePlan, billingCycle)}`}
                      </button>
                    </div>
                  )}
                </div>

                {/* Chats Dropdown */}
                <div className="relative" ref={chatsMenuRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setIsChatsOpen(!isChatsOpen);
                      setIsUpgradeOpen(false);
                      setIsProfileMenuOpen(false);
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
                    {hasUnreadChats && (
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
                                  <p className="text-xs font-semibold text-foreground truncate flex items-center gap-1.5">
                                    <span>@{conv.with}</span>
                                    {(conv.missedCallCount || 0) > 0 && (
                                      <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-rose-500/15 text-rose-500">
                                        {conv.missedCallCount} missed
                                      </span>
                                    )}
                                  </p>
                                  <span className="text-[10px] text-muted shrink-0">
                                    {formatTimestamp(conv.timestamp)}
                                  </span>
                                </div>
                                <p className={`text-[11px] truncate flex items-center gap-1 ${
                                  (conv.missedCallCount || 0) > 0 || (conv.lastMessageType === 'call' && (conv.lastCallStatus === 'missed' || conv.lastCallStatus === 'declined'))
                                    ? 'text-rose-500 font-medium'
                                    : 'text-muted'
                                }`}>
                                  {conv.lastMessageType === 'call' && (conv.lastCallStatus === 'missed' || conv.lastCallStatus === 'declined') && (
                                    <PhoneMissed className="w-3 h-3 shrink-0" />
                                  )}
                                  <span className="truncate">{conv.lastMessage || 'Sent an attachment'}</span>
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
                    className="flex items-center gap-1.5 p-0.5 rounded-full hover:ring-2 hover:ring-purple-500/50 transition-all cursor-pointer select-none"
                    title="Artist account menu"
                    aria-label="Open artist profile menu"
                  >
                    <div className="w-8 h-8 rounded-full overflow-hidden bg-surface border border-border shrink-0 shadow-xs">
                      {user?.imageUrl ? (
                        <img src={user.imageUrl} alt={user.fullName || 'Artist'} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full bg-purple-500/10 text-purple-600 flex items-center justify-center font-bold text-xs">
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
                        <span className="inline-block mt-1 text-[9px] font-semibold uppercase tracking-wider text-purple-600 dark:text-purple-400 bg-purple-500/10 border border-purple-500/20 px-1.5 py-0.5 rounded">
                          Artist Account
                        </span>
                      </div>

                      {/* Artist Studio / Dashboard */}
                      <Link
                        href="/dashboard"
                        onClick={() => setIsProfileMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors"
                      >
                        <LayoutDashboard className="w-4 h-4 text-purple-500" />
                        <span>Artist Studio / Dashboard</span>
                      </Link>

                      {/* Wallet & Currency */}
                      <Link
                        href="/dashboard?tab=wallet"
                        onClick={() => setIsProfileMenuOpen(false)}
                        className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors"
                      >
                        <span className="flex items-center gap-2.5">
                          <Wallet className="w-4 h-4 text-amber-500" />
                          <span>Wallet</span>
                        </span>
                        <span className="text-[11px] font-semibold text-muted tabular-nums">
                          {walletLoaded ? formatCurrency(balance) : '···'}
                        </span>
                      </Link>

                      {/* Chats / Inbox */}
                      <Link
                        href="/chat"
                        onClick={() => setIsProfileMenuOpen(false)}
                        className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors"
                      >
                        <span className="flex items-center gap-2.5">
                          <MessageSquare className="w-4 h-4 text-emerald-500" />
                          <span>Chats / Inbox</span>
                        </span>
                        {hasUnreadChats && (
                          <span className="w-2 h-2 rounded-full bg-purple-500 animate-pulse" />
                        )}
                      </Link>

                      {user?.username && (
                        <Link
                          href={`/${user.username}`}
                          onClick={() => setIsProfileMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors"
                        >
                          <User className="w-4 h-4 text-cyan-500" />
                          <span>View Public Profile</span>
                        </Link>
                      )}

                      <div className="border-t border-border/50 my-1" />

                    <Link
                      href="/supertalks"
                      onClick={() => setIsProfileMenuOpen(false)}
                      className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors"
                    >
                      <span className="flex items-center gap-2.5">
                        <Zap className="w-4 h-4 text-amber-500" />
                        <span>⚡ Supertalks</span>
                      </span>
                      <span className="text-[10px] font-bold text-emerald-500">Live</span>
                    </Link>

                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        setIsUpgradeOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors cursor-pointer text-left"
                    >
                      <Zap className="w-4 h-4 text-muted" strokeWidth={1.5} />
                      <span>Upgrade</span>
                    </button>

                    <Link
                      href="/#how-it-works"
                      onClick={() => setIsProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors"
                    >
                      <Compass className="w-4 h-4 text-muted" />
                      <span>How It Works</span>
                    </Link>

                    <Link
                      href="/about"
                      onClick={() => setIsProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors"
                    >
                      <HelpCircle className="w-4 h-4 text-blue-500" />
                      <span>About</span>
                    </Link>

                    <Link
                      href="/roadmap"
                      onClick={() => setIsProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors"
                    >
                      <Calendar className="w-4 h-4 text-purple-500" />
                      <span>Roadmap</span>
                    </Link>

                    <div className="border-t border-border/50 my-1" />

                    {/* Safety, Theme, Fullscreen */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        setIsSafetyOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors cursor-pointer text-left"
                    >
                      <ShieldCheck className="w-4 h-4 text-emerald-500" />
                      <span>Safety Guidelines</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors cursor-pointer text-left"
                    >
                      <span className="flex items-center gap-2.5">
                        {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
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
                        {isFullscreen ? <Minimize2 className="w-4 h-4 text-emerald-400" /> : <Maximize className="w-4 h-4 text-muted" />}
                        <span>Fullscreen</span>
                      </span>
                    </button>

                    <div className="border-t border-border/50 my-1" />

                    <button
                      type="button"
                      onClick={() => signOut(() => router.push('/'))}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer text-left"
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

      {/* Safety Modal */}
      <SafetyModal
        isOpen={isSafetyOpen}
        onClose={() => setIsSafetyOpen(false)}
      />

      {/* Upgrade outcome dialog */}
      {AlertDialog}
    </>
  );
}
