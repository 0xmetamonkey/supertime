/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars, react-hooks/exhaustive-deps, @next/next/no-img-element, jsx-a11y/alt-text */
'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence, Variants } from 'framer-motion';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Wallet,
  Settings,
  LayoutDashboard,
  Calendar,
  Share,
  CheckCircle,
  MessageSquare,
  User,
  Sun,
  Moon,
  Sparkles,
  PhoneCall,
  Zap,
  QrCode,
  PanelLeftClose,
  FileText,
  ExternalLink,
  Trash2,
  X,
} from 'lucide-react';
import { UserButton } from "@clerk/nextjs";
import { useConfirmDialog } from '../components/ConfirmDialog';

import OverviewTab from './OverviewTab';
import WalletTab from './WalletTab';
import BookingsTab from './BookingsTab';
import PostsTab from './PostsTab';
import ProfileEditor from './ProfileEditor';
import SettingsClient from '../studio/settings/SettingsClient';
import SupertimeLogo from '../components/SupertimeLogo';
import InboxTab from './InboxTab';
import { useTheme } from '../components/ThemeProvider';
import { getContrastForeground } from '../lib/theme';
import MessagesPanel from '../components/chat/upgrade/MessagesPanel';
import ActiveChatWindow from '../components/chat/upgrade/ActiveChatWindow';
import ProfileQRModal from '../components/ProfileQRModal';

interface UIProps {
  session: any;
  username: string | null;
  role?: string | null;
  plan?: 'free' | 'pro' | 'pro_plus' | 'enterprise';
  isPro?: boolean;
  initialBalance: number;
  initialWithdrawable: number;
  initialSettings?: any;
}

type Tab = 'overview' | 'bookings' | 'wallet' | 'feast' | 'settings' | 'inbox';

export default function DashboardClient({ session, username: initialUsername, role: initialRole, plan = 'free', isPro = false, initialBalance, initialWithdrawable, initialSettings }: UIProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { theme, setTheme, accentColor } = useTheme();

  // Platform Identity State
  const [username, setUsername] = useState(initialUsername);
  const [role, setRole] = useState(initialRole);

  // Onboarding State
  const [onboardingStep, setOnboardingStep] = useState(1);
  const [claimInput, setClaimInput] = useState('');
  const [selectedRole, setSelectedRole] = useState<'creator' | 'fan' | null>(null);
  const [isClaiming, setIsClaiming] = useState(false);
  const [claimError, setClaimError] = useState('');

  const [activeTab, setActiveTab] = useState<Tab>(() => {
    const tabParam = searchParams.get('tab');
    const toParam = searchParams.get('to');
    if (tabParam && ['overview', 'bookings', 'wallet', 'feast', 'settings', 'inbox'].includes(tabParam)) {
      return tabParam as Tab;
    }
    if (toParam) return 'inbox';
    return 'overview';
  });
  const [balance, setBalance] = useState(initialBalance);
  const [withdrawable, setWithdrawable] = useState(initialWithdrawable);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showQRModal, setShowQRModal] = useState(false);
  const [activeChatUser, setActiveChatUser] = useState<string | null>(() => searchParams.get('to'));
  const [chatSource, setChatSource] = useState<'profile' | 'inbox'>(() =>
    searchParams.get('source') === 'profile' ? 'profile' : 'inbox'
  );
  const [selectedInboxUser, setSelectedInboxUser] = useState<string | null>(null);
  const [unreadFrom, setUnreadFrom] = useState<Set<string>>(new Set());
  const [chatListRefreshKey, setChatListRefreshKey] = useState(0);
  const [settingsView, setSettingsView] = useState<'list' | 'profile'>(() =>
    searchParams.get('section') === 'profile' ? 'profile' : 'list'
  );
  const [isAcceptingCalls, setIsAcceptingCalls] = useState<boolean>(
    initialSettings?.isAcceptingCalls ?? true
  );
  const [isTogglingInstant, setIsTogglingInstant] = useState(false);

  const handleToggleInstantCallsHeader = async () => {
    if (isTogglingInstant) return;
    const prev = isAcceptingCalls;
    const next = !prev;
    setIsAcceptingCalls(next);
    setIsTogglingInstant(true);
    try {
      const res = await fetch('/api/studio/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isAcceptingCalls: next }),
      });
      if (!res.ok) setIsAcceptingCalls(prev);
    } catch {
      setIsAcceptingCalls(prev);
    } finally {
      setIsTogglingInstant(false);
    }
  };
  const { confirm: confirmAction, ConfirmDialog } = useConfirmDialog();

  const hasUnreadInbox = unreadFrom.size > 0;

  // Listen for unread chat events from GlobalChatListener
  useEffect(() => {
    const handler = (e: Event) => {
      const from = (e as CustomEvent).detail?.from?.toLowerCase();
      if (from) {
        setUnreadFrom(prev => {
          const next = new Set(prev);
          next.add(from);
          return next;
        });
      }
    };
    window.addEventListener('supertime:unread-chat', handler);
    return () => window.removeEventListener('supertime:unread-chat', handler);
  }, []);

  // Automatically mark the current active chat user as read
  useEffect(() => {
    if (activeTab === 'inbox' && activeChatUser) {
      const recipientLower = activeChatUser.toLowerCase();
      if (unreadFrom.has(recipientLower)) {
        setUnreadFrom(prev => {
          const next = new Set(prev);
          next.delete(recipientLower);
          return next;
        });
      }
    }
  }, [activeTab, activeChatUser, unreadFrom]);

  // User-controlled collapsible sidebar state with persistent preference
  const [isSidebarManuallyCollapsed, setIsSidebarManuallyCollapsed] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('supertime_sidebar_collapsed');
      if (saved !== null) {
        setIsSidebarManuallyCollapsed(saved === 'true');
      }
    } catch (e) {
      // Ignore in SSR/restricted environments
    }
  }, []);

  const toggleSidebar = () => {
    setIsSidebarManuallyCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem('supertime_sidebar_collapsed', String(next));
      } catch (e) {}
      return next;
    });
  };

  // Derived state: sidebar is collapsed when manually toggled OR when a chat is open
  const isSidebarCollapsed = isSidebarManuallyCollapsed || (activeTab === 'inbox' && !!activeChatUser);
  // Chat view mode: split-screen when a chat is active
  const isChatSplitView = activeTab === 'inbox' && !!activeChatUser;

  // Lock outer document scroll & remove root body pb-20 on /dashboard so mobile has zero extra bottom space or outline scroll
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevBodyPaddingBottom = body.style.paddingBottom;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverscroll = body.style.overscrollBehavior;
    const prevBodyPosition = body.style.position;
    const prevBodyInset = body.style.inset;
    const prevBodyWidth = body.style.width;

    // Dashboard uses its own h-[100dvh] <main>, so root body pb-20 creates dead space & outer scroll on phones
    body.style.paddingBottom = '0px';
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overscrollBehavior = 'none';

    if (isChatSplitView) {
      window.scrollTo(0, 0);
      body.style.position = 'fixed';
      body.style.inset = '0';
      body.style.width = '100%';
    }

    return () => {
      body.style.paddingBottom = prevBodyPaddingBottom;
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overscrollBehavior = prevBodyOverscroll;
      body.style.position = prevBodyPosition;
      body.style.inset = prevBodyInset;
      body.style.width = prevBodyWidth;
    };
  }, [isChatSplitView]);

  // Sync tab and active chat user from URL parameters when navigating via links/notifications
  useEffect(() => {
    const tabParam = searchParams.get('tab');
    const toParam = searchParams.get('to');
    const sourceParam = searchParams.get('source');
    if (tabParam && ['overview', 'bookings', 'wallet', 'feast', 'settings', 'inbox'].includes(tabParam)) {
      setActiveTab(tabParam as Tab);
    } else if (toParam) {
      setActiveTab('inbox');
    }

    if (toParam) {
      setActiveChatUser(toParam);
      setChatSource(sourceParam === 'profile' ? 'profile' : 'inbox');
    } else if (tabParam === 'inbox') {
      setActiveChatUser(null);
      setChatSource('inbox');
    }
  }, [searchParams]);

  // Sync state changes back to URL parameters dynamically (skipping initial mount race)
  const didMountUrlSyncRef = React.useRef(false);
  useEffect(() => {
    if (!didMountUrlSyncRef.current) {
      didMountUrlSyncRef.current = true;
      return;
    }

    const params = new URLSearchParams(window.location.search);
    let changed = false;

    if (params.get('tab') !== activeTab) {
      params.set('tab', activeTab);
      changed = true;
    }

    if (activeTab === 'inbox' && activeChatUser) {
      if (params.get('to') !== activeChatUser) {
        params.set('to', activeChatUser);
        changed = true;
      }
    } else if (params.has('to')) {
      params.delete('to');
      changed = true;
    }

    if (changed) {
      const newUrl = `${window.location.pathname}?${params.toString()}`;
      window.history.replaceState({ ...window.history.state, as: newUrl, url: newUrl }, '', newUrl);
    }
  }, [activeTab, activeChatUser]);

  // Clear activeChatUser and long-press selection when switching away from inbox
  const handleTabChange = (tab: Tab) => {
    if (tab !== 'inbox') {
      setActiveChatUser(null);
      setSelectedInboxUser(null);
    }
    setActiveTab(tab);
    router.replace(`/dashboard?tab=${tab}`, { scroll: false });
  };

  const handleDeleteSelectedInboxChat = async () => {
    if (!selectedInboxUser || !username) return;
    const target = selectedInboxUser;
    const ok = await confirmAction({
      title: 'Delete chat?',
      message: `Remove your conversation with @${target} from your inbox?`,
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      const res = await fetch('/api/chat/inbox', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, recipient: target }),
      });
      if (res.ok) {
        setUnreadFrom(prev => {
          const next = new Set(prev);
          next.delete(target.toLowerCase());
          return next;
        });
        setSelectedInboxUser(null);
        setChatListRefreshKey(k => k + 1);
      }
    } catch (err) {
      console.error('Failed to delete chat:', err);
    }
  };

  const handleCompleteOnboarding = async () => {
    if (!claimInput || !selectedRole) return;
    setIsClaiming(true);
    setClaimError('');
    try {
      const { completeOnboarding } = await import('../actions');
      const res = await completeOnboarding(claimInput, selectedRole);
      if (res.success) {
        setUsername(res.username);
        setRole(res.role);
        // Force a hard refresh to ensure server components (like the Global Chat Listener) pick up the new KV data
        window.location.href = '/dashboard';
      }
    } catch (e: any) {
      setClaimError(e.message || 'Failed to claim username.');
      setIsClaiming(false);
    }
  };

  // --- THE ONBOARDING GATE ---
  if (!username || !role) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 font-sans">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full bg-surface border border-border p-8 rounded-3xl shadow-2xl"
        >
          <div className="flex justify-center mb-6">
            <div className="w-16 h-16 bg-foreground/5 rounded-2xl flex items-center justify-center">
              <span className="text-2xl font-bold text-foreground">S</span>
            </div>
          </div>

          {onboardingStep === 1 ? (
            <>
              <h1 className="text-2xl font-bold text-foreground text-center mb-2">Welcome to Supertime</h1>
              <p className="text-muted text-center mb-8">How do you plan to use the platform?</p>

              <div className="space-y-4">
                <button
                  onClick={() => {
                    setSelectedRole('creator');
                    setClaimInput('');
                    setClaimError('');
                    setOnboardingStep(2);
                  }}
                  className="w-full flex items-center p-4 border border-border rounded-xl hover:border-foreground hover:bg-foreground/5 transition-all text-left group"
                >
                  <div className="w-12 h-12 bg-surface border border-border rounded-lg flex items-center justify-center group-hover:bg-foreground/10 transition-colors shrink-0 mr-4">
                    <Sparkles className="w-6 h-6 text-foreground" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-foreground">I am an Artist</h3>
                    <p className="text-sm text-muted">I want to host paid calls, receive tips, and connect with my believers.</p>
                  </div>
                </button>

                <button
                  onClick={() => {
                    setSelectedRole('fan');
                    setClaimInput(`believer_${Math.random().toString(36).slice(2, 8)}`);
                    setClaimError('');
                    setOnboardingStep(2);
                  }}
                  className="w-full flex items-center p-4 border border-border rounded-xl hover:border-foreground hover:bg-foreground/5 transition-all text-left group"
                >
                  <div className="w-12 h-12 bg-surface border border-border rounded-lg flex items-center justify-center group-hover:bg-foreground/10 transition-colors shrink-0 mr-4">
                    <MessageSquare className="w-6 h-6 text-foreground" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-foreground">I am a Believer</h3>
                    <p className="text-sm text-muted">I just want to message and book calls with my favorite artists.</p>
                  </div>
                </button>
              </div>

              <div className="mt-8 text-center">
                <UserButton />
              </div>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-bold text-foreground text-center mb-2">Choose your identity</h1>
              <p className="text-muted text-center mb-8">
                {selectedRole === 'fan'
                  ? 'We generated a default username for you — customize it or continue right away.'
                  : 'This is your unique handle on Supertime.'}
              </p>

              <div className="relative mb-6">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted font-medium text-lg">@</span>
                <input
                  type="text"
                  value={claimInput}
                  onChange={(e) => {
                    setClaimInput(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''));
                    setClaimError('');
                  }}
                  placeholder="username"
                  className="w-full pl-10 pr-4 py-4 bg-background border border-border rounded-xl text-lg text-foreground font-medium focus:outline-none focus:ring-2 focus:ring-foreground/50 transition-all"
                />
              </div>

              {claimError && (
                <p className="text-red-500 text-sm mb-6 text-center font-medium bg-red-500/10 py-2 rounded-lg">{claimError}</p>
              )}

              <div className="flex gap-3">
                <button
                  onClick={() => setOnboardingStep(1)}
                  className="px-6 py-4 rounded-xl border border-border text-foreground font-medium hover:bg-surface transition-colors"
                >
                  Back
                </button>
                <button
                  onClick={handleCompleteOnboarding}
                  disabled={!claimInput || isClaiming}
                  className="flex-1 bg-foreground text-background font-semibold py-4 rounded-xl hover:opacity-90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isClaiming ? <div className="w-4 h-5 border-2 border-background/30 border-t-background rounded-full animate-spin" /> : "Complete Setup"}
                </button>
              </div>
            </>
          )}
        </motion.div>
      </div>
    );
  }

  // --- THE DASHBOARD ---
  const isCreator = role === 'creator';

  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.1 }
    }
  };

  const menuItems = [
    { label: 'Overview', icon: LayoutDashboard, id: 'overview' as const },
    { label: 'Bookings', icon: Calendar, id: 'bookings' as const },
    { label: 'Inbox', icon: MessageSquare, id: 'inbox' as const },
    { label: 'Posts', icon: FileText, id: 'feast' as const },
    { label: 'Wallet', icon: Wallet, id: 'wallet' as const },
    ...(isCreator ? [
      { label: 'Settings', icon: Settings, id: 'settings' as const },
    ] : []),
  ];

  return (
    <div
      data-custom-accent={accentColor ? 'true' : undefined}
      style={
        accentColor
          ? ({
              '--accent': accentColor,
              '--accent-fg': getContrastForeground(accentColor),
            } as React.CSSProperties)
          : undefined
      }
      className={`${isChatSplitView ? 'h-[100dvh] w-full overscroll-none' : 'min-h-screen'} bg-background text-foreground font-sans flex overflow-hidden transition-colors`}
    >
      {/* COLLAPSIBLE SIDEBAR (hidden in fullscreen Chats view) */}
      {!isChatSplitView && (
      <aside
        className={`hidden lg:flex flex-col bg-surface border-r border-border h-screen sticky top-0 z-50 sidebar-collapsible relative ${isSidebarCollapsed ? 'sidebar-collapsed' : ''}`}
        style={{ width: isSidebarCollapsed ? 'var(--sidebar-collapsed)' : 'var(--sidebar-expanded)' }}
      >
        {/* Minimalist Right Edge Border Hover Strip (only when collapsed) */}
        {isSidebarCollapsed && (
          <button
            type="button"
            onClick={toggleSidebar}
            className="absolute -right-2 top-0 bottom-0 w-4 z-50 cursor-ew-resize outline-none select-none bg-transparent"
            title="Expand sidebar"
            aria-label="Expand sidebar"
          />
        )}

        <div className={`p-4 sm:p-5 flex items-center ${isSidebarCollapsed ? 'px-4 flex justify-center' : 'justify-between'}`}>
          <div className="flex items-center gap-2.5 cursor-pointer select-none group" onClick={() => router.push('/')}>
            {isSidebarCollapsed ? (
              <SupertimeLogo size="sm" variant="mark" />
            ) : (
              <>
                <SupertimeLogo size="sm" variant="mark" />
                <span className="text-lg font-bold tracking-tight text-foreground sidebar-logo-text group-hover:opacity-90">supertime.</span>
                <span className="text-[9px] font-black uppercase tracking-wider bg-foreground text-background px-1.5 py-0.5 rounded-full shadow-sm">Beta</span>
              </>
            )}
          </div>
          {!isSidebarCollapsed && (
            <button
              type="button"
              onClick={toggleSidebar}
              className="p-1.5 rounded-lg text-muted hover:text-foreground hover:bg-background border border-transparent hover:border-border/60 transition-all cursor-pointer active:scale-95"
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        <nav className={`flex-1 space-y-1 ${isSidebarCollapsed ? 'p-2' : 'p-4'}`}>
          {menuItems.map((item) => (
            <button
              key={item.id}
              onClick={() => handleTabChange(item.id)}
              className={`sidebar-nav-item relative w-full flex items-center gap-3 rounded-md transition-all text-sm font-medium ${isSidebarCollapsed ? 'justify-center px-0 py-3' : 'px-4 py-2.5'
                } ${activeTab === item.id
                  ? 'bg-background text-foreground'
                  : 'text-muted hover:bg-background hover:text-foreground'
                }`}
            >
              <item.icon className="w-4 h-4 shrink-0" />
              {!isSidebarCollapsed && <span className="sidebar-label">{item.label}</span>}
              {isSidebarCollapsed && <span className="sidebar-tooltip">{item.label}</span>}
              {item.id === 'inbox' && hasUnreadInbox && (
                <span className="absolute top-1.5 right-1.5 flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-neo-pink opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-neo-pink" />
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className={`${isSidebarCollapsed ? 'p-2' : 'p-4'} space-y-2`}>
          <button
            onClick={() => router.push('/supertalks')}
            className={`sidebar-nav-item relative w-full flex items-center gap-2 text-sm font-bold bg-amber-500/10 text-amber-500 hover:bg-amber-500 hover:text-black rounded-md transition-all ${
              isSidebarCollapsed ? 'justify-center px-0 py-3' : 'justify-center px-4 py-2.5'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            {!isSidebarCollapsed && <span>Supertalks</span>}
            {isSidebarCollapsed && <span className="sidebar-tooltip">Supertalks</span>}
          </button>
          <button
            onClick={() => window.location.href = "/pricing"}
            className={`sidebar-nav-item relative w-full flex items-center gap-2 text-sm font-bold bg-rose-500/10 text-rose-500 hover:bg-rose-500 hover:text-white rounded-md transition-all ${
              isSidebarCollapsed ? 'justify-center px-0 py-3' : 'justify-center px-4 py-2.5'
            }`}
          >
            <Zap className="w-4 h-4 shrink-0" />
            {!isSidebarCollapsed && <span>Upgrade to Pro</span>}
            {isSidebarCollapsed && <span className="sidebar-tooltip">Upgrade</span>}
          </button>
        </div>
      </aside>
      )}

      {/* MOBILE DASHBOARD VIEW — sub-tabs moved to header for clean native navigation */}

      {/* MAIN CONTENT AREA */}
      {isChatSplitView ? (
        /* ── CHAT SPLIT-SCREEN MODE ── */
        <main className="fixed inset-0 z-40 w-full h-[100dvh] lg:static lg:z-auto lg:w-auto flex-1 flex overflow-hidden overscroll-none bg-background transition-colors">
          {/* Left: Messages Panel (conversation list) */}
          <div className={`${activeChatUser ? 'hidden lg:flex' : 'flex w-full lg:w-auto'} h-full min-h-0 flex-col shrink-0`}>
            <MessagesPanel
              key={chatListRefreshKey}
              username={username || ''}
              activeChatUser={activeChatUser}
              onSelectChat={(chatUser) => {
                setChatSource('inbox');
                setActiveChatUser(chatUser);
              }}
              onBack={() => handleTabChange('overview')}
              unreadFrom={unreadFrom}
            />
          </div>

          {/* Right: Active Chat Window */}
          {activeChatUser && session && (
            <div className={`${activeChatUser ? 'flex' : 'hidden lg:flex'} flex-1 w-full h-full min-h-0 min-w-0 flex-col overflow-hidden`}>
              <ActiveChatWindow
                user={{
                  id: session.user.id,
                  username: username || '',
                  email: session.user.email || '',
                }}
                recipient={activeChatUser}
                balance={balance}
                source={chatSource}
                onBalanceChange={(nextBal) => setBalance(nextBal)}
                onBack={() => setActiveChatUser(null)}
                onDeleteChat={() => setChatListRefreshKey(k => k + 1)}
              />
            </div>
          )}

          {/* Placeholder when no chat selected (desktop) */}
          {!activeChatUser && (
            <div className="hidden lg:flex flex-1 items-center justify-center bg-background">
              <div className="text-center">
                <div className="w-16 h-16 bg-foreground/5 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <MessageSquare className="w-8 h-8 text-muted" />
                </div>
                <h3 className="font-semibold text-foreground text-lg mb-1">Select a conversation</h3>
                <p className="text-muted text-sm">Choose a chat from the list to start messaging</p>
              </div>
            </div>
          )}
        </main>
      ) : (
        /* ── NORMAL DASHBOARD MODE ── */
        <main className="flex-1 h-[100dvh] overflow-y-auto custom-scrollbar bg-background pb-20 lg:pb-0 transition-colors">
          <header className={`sticky top-0 z-40 bg-background/85 backdrop-blur-md px-4 sm:px-6 py-3.5 lg:px-12 lg:py-6 transition-colors ${activeTab === 'inbox' ? '' : 'border-b border-border/60'}`}>
            {activeTab === 'inbox' && selectedInboxUser ? (
              <div className="flex justify-between items-center w-full">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedInboxUser(null)}
                    aria-label="Cancel selection"
                    className="w-8 h-8 -ml-1 rounded-full flex items-center justify-center text-muted hover:text-foreground hover:bg-surface transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <span className="text-base font-bold text-foreground truncate">
                    {selectedInboxUser}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleDeleteSelectedInboxChat}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold shadow-sm active:scale-95 transition-all cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            ) : (
            <div className="flex justify-between items-center w-full">
              <h2 className="text-base sm:text-lg font-bold text-foreground">
                {menuItems.find(m => m.id === activeTab)?.label}
              </h2>
              <div className="flex items-center gap-2 sm:gap-2.5">
                {username && (
                  <>
                    {/* Instant Calls Toggle in Top Corner */}
                    {isCreator && (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isAcceptingCalls}
                        disabled={isTogglingInstant}
                        onClick={handleToggleInstantCallsHeader}
                        title={
                          isAcceptingCalls
                            ? 'Instant Calls ON — visible as Available Now'
                            : 'Instant Calls OFF — scheduled bookings only'
                        }
                        className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-full border text-xs font-medium transition-all cursor-pointer disabled:opacity-60 ${
                          isAcceptingCalls
                            ? 'border-foreground/30 bg-surface text-foreground'
                            : 'border-border bg-transparent text-muted hover:text-foreground'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            isAcceptingCalls ? 'bg-foreground animate-pulse' : 'bg-muted/60'
                          }`}
                          style={
                            isAcceptingCalls && accentColor
                              ? { backgroundColor: accentColor }
                              : undefined
                          }
                        />
                        <span className="hidden sm:inline">Instant</span>
                        <span
                          className={`relative inline-flex h-4 w-7 shrink-0 rounded-full transition-colors ${
                            isAcceptingCalls ? 'bg-foreground' : 'bg-border'
                          }`}
                          style={
                            isAcceptingCalls && accentColor
                              ? { backgroundColor: accentColor }
                              : undefined
                          }
                        >
                          <span
                            className={`pointer-events-none inline-block h-3 w-3 mt-0.5 rounded-full bg-background transition-transform ${
                              isAcceptingCalls ? 'translate-x-3.5' : 'translate-x-0.5'
                            }`}
                          />
                        </span>
                      </button>
                    )}

                    {/* Clear, identifiable public profile link */}
                    <a
                      href={`/${username}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Open public profile: supertime.wtf/${username}`}
                      className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border/80 bg-surface/60 hover:border-foreground/40 text-xs font-medium text-foreground transition-colors"
                    >
                      <span className="max-w-[160px] truncate">supertime.wtf/{username}</span>
                      <ExternalLink className="w-3 h-3 text-muted shrink-0" />
                    </a>

                    {/* Compact circular QR icon button */}
                    <button
                      type="button"
                      onClick={() => setShowQRModal(true)}
                      aria-label="Open QR Code"
                      title="Profile QR Code"
                      className="w-8 h-8 rounded-full border border-border flex items-center justify-center text-foreground hover:bg-surface hover:border-foreground/40 transition-colors cursor-pointer shrink-0"
                    >
                      <QrCode className="w-4 h-4" />
                    </button>

                    <div className="flex items-center">
                      <UserButton />
                    </div>
                  </>
                )}
              </div>
            </div>
            )}

            {/* Mobile Horizontal Sub-Tab Strip */}
            <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-2.5 -mx-1 px-1">
              {menuItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => handleTabChange(item.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    activeTab === item.id
                      ? 'bg-foreground text-background shadow-xs'
                      : 'bg-surface border border-border/50 text-muted hover:text-foreground'
                  }`}
                >
                  <item.icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                  {item.id === 'inbox' && hasUnreadInbox && (
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                  )}
                </button>
              ))}
            </div>
          </header>

          <div className={activeTab === 'inbox' ? 'px-0 sm:px-6 lg:px-12 pb-6 sm:pb-12 pt-0 sm:pt-4' : 'px-4 sm:px-6 lg:px-12 pb-8 pt-6 sm:pt-8'}>
            <motion.div
              initial="hidden"
              animate="visible"
              variants={containerVariants}
              className="space-y-12"
            >
              {activeTab === 'overview' && (
                <OverviewTab
                  username={username}
                  initialSettings={initialSettings}
                  balance={balance}
                  withdrawable={withdrawable}
                  setActiveTab={(tab: string) => handleTabChange(tab as Tab)}
                />
              )}

              {activeTab === 'bookings' && (
                <BookingsTab
                  username={username || ''}
                />
              )}

              {activeTab === 'inbox' && (
                <InboxTab
                  key={chatListRefreshKey}
                  username={username || ''}
                  onSelectChat={(chatUser: string) => {
                    setSelectedInboxUser(null);
                    setChatSource('inbox');
                    setActiveChatUser(chatUser);
                  }}
                  unreadFrom={unreadFrom}
                  setUnreadFrom={setUnreadFrom}
                  selectedForAction={selectedInboxUser}
                  onSelectForAction={setSelectedInboxUser}
                />
              )}

              {activeTab === 'feast' && (
                <PostsTab username={username || ''} />
              )}

              {activeTab === 'wallet' && (
                <WalletTab
                  balance={balance}
                  withdrawable={withdrawable}
                  username={username}
                />
              )}

              {activeTab === 'settings' && (
                settingsView === 'profile' ? (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between border-b border-border pb-4">
                      <button
                        type="button"
                        onClick={() => setSettingsView('list')}
                        className="inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-foreground transition-colors cursor-pointer"
                      >
                        ← Back to Settings
                      </button>
                      <span className="text-xs font-medium text-muted">Profile &amp; Media Editor</span>
                    </div>
                    <ProfileEditor username={username || ''} initialSettings={{
                      profileImage: initialSettings?.profileImage || '',
                      coverImage: initialSettings?.coverImage || '',
                      introVideo: initialSettings?.introVideo || '',
                      socials: initialSettings?.socials ?? { instagram: '', x: '', youtube: '', website: '' },
                      faqs: initialSettings?.faqs || [],
                      templates: initialSettings?.templates || [],
                      displayName: initialSettings?.displayName || '',
                      bio: initialSettings?.bio || '',
                      moveMe: initialSettings?.moveMe || null,
                    }} />
                  </div>
                ) : (
                  <SettingsClient
                    username={username || undefined}
                    plan={plan}
                    isPro={isPro}
                    hasIntroVideo={Boolean(initialSettings?.introVideo)}
                    onEditProfile={() => setSettingsView('profile')}
                    initialSettings={{
                      videoRate: initialSettings?.videoRate ?? 100,
                      audioRate: initialSettings?.audioRate ?? 50,
                      isAcceptingCalls: initialSettings?.isAcceptingCalls ?? true,
                      subscriptionPrice: initialSettings?.subscriptionPrice ?? 199,
                      upiId: initialSettings?.upiId ?? '',
                      roomType: initialSettings?.roomType || 'audio',
                      isRoomFree: initialSettings?.isRoomFree ?? true,
                      videoProvider: initialSettings?.videoProvider || 'supercalls',
                      isGoogleConnected: initialSettings?.isGoogleConnected ?? false,
                      isZoomConnected: initialSettings?.isZoomConnected ?? false,
                      accentColor: initialSettings?.accentColor ?? null,
                      dmPolicy: initialSettings?.dmPolicy ?? 'paid',
                      dmRate: initialSettings?.dmRate ?? 10,
                    }}
                  />
                )
              )}
            </motion.div>
          </div>
        </main>
      )}

      {/* Profile QR & Share Modal */}
      {username && (
        <ProfileQRModal
          isOpen={showQRModal}
          onClose={() => setShowQRModal(false)}
          username={username}
          displayName={initialSettings?.displayName}
          profileImage={initialSettings?.profileImage}
          bio={initialSettings?.bio}
        />
      )}
      {ConfirmDialog}
    </div>
  );
}
