'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence, Variants } from 'framer-motion';
import { useRouter } from 'next/navigation';
import Ably from 'ably';
import {
  Activity,
  Radio,
  Users,
  Wallet,
  Megaphone,
  LogOut,
  RefreshCw,
  Pause,
  Play,
  Volume2,
  VolumeX,
  IndianRupee,
} from 'lucide-react';
import { useClerk, UserButton, useUser } from '@clerk/nextjs';
import { playMoneyCameSound, unlockSoundEffects } from '../utils/soundEffects';

import AnalyticsTab from './AnalyticsTab';
import EventsTab from './EventsTab';
import UsersTab from './UsersTab';
import WithdrawalsTab from './WithdrawalsTab';
import MarketingTab from './MarketingTab';
import UserInspectorDrawer from './UserInspectorDrawer';
import {
  AdminConfig,
  AdminUser,
  AdminWithdrawal,
  AnalyticsPayload,
  LiveSession,
  StreamEventRecord,
} from './types';

type Tab = 'analytics' | 'events' | 'users' | 'withdrawals' | 'marketing';

const MONEY_IN_TYPES = new Set([
  'payment_wallet_topup',
  'payment_product',
  'payment_norpo',
  'tip_sent',
  'plan_upgraded',
  'subscription_purchased',
  'fundraise_donated',
  'booking_created',
  'roulette_extend',
  'wallet_split',
  'earning',
]);

function isIncomingMoneyEvent(ev: StreamEventRecord): boolean {
  if (ev.type === 'withdrawal_requested') return false;
  return MONEY_IN_TYPES.has(ev.type) || (ev.category === 'revenue' && (ev.amount ?? 0) > 0);
}

interface MoneyAlert {
  id: string;
  amount: number;
  type: string;
  actor?: string;
  target?: string;
  label?: string;
}

export default function AdminClient() {
  const router = useRouter();
  const { signOut } = useClerk();
  const { user } = useUser();

  const [activeTab, setActiveTab] = useState<Tab>('analytics');
  const [range, setRange] = useState<'7d' | '30d'>('7d');
  const [isLive, setIsLive] = useState(true);
  const [ablyConnected, setAblyConnected] = useState(false);

  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [withdrawals, setWithdrawals] = useState<AdminWithdrawal[]>([]);
  const [config, setConfig] = useState<AdminConfig | null>(null);
  const [usersLoading, setUsersLoading] = useState(true);

  const [inspectEmail, setInspectEmail] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [moneyAlerts, setMoneyAlerts] = useState<MoneyAlert[]>([]);

  const ablyRef = useRef<Ably.Realtime | null>(null);
  const soundEnabledRef = useRef(true);
  const seenMoneyIdsRef = useRef<Set<string>>(new Set());
  const seededMoneyIdsRef = useRef(false);

  // Restore sound preference and unlock AudioContext on first user interaction
  useEffect(() => {
    try {
      const saved = localStorage.getItem('st_admin_sound');
      if (saved === 'off') {
        setSoundEnabled(false);
        soundEnabledRef.current = false;
      }
    } catch {}

    const unlock = () => {
      unlockSoundEffects();
    };
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  const triggerMoneyAlert = useCallback((ev: StreamEventRecord) => {
    if (seenMoneyIdsRef.current.has(ev.id)) return;
    seenMoneyIdsRef.current.add(ev.id);

    if (soundEnabledRef.current) {
      playMoneyCameSound();
    }

    const alert: MoneyAlert = {
      id: ev.id,
      amount: ev.amount || 0,
      type: ev.type,
      actor: ev.actorUsername ? `@${ev.actorUsername}` : ev.actorEmail,
      target: ev.targetUsername ? `@${ev.targetUsername}` : undefined,
      label: ev.label,
    };
    setMoneyAlerts((prev) => [alert, ...prev].slice(0, 4));
    setTimeout(() => {
      setMoneyAlerts((prev) => prev.filter((a) => a.id !== alert.id));
    }, 5500);
  }, []);

  const toggleSound = () => {
    unlockSoundEffects();
    setSoundEnabled((prev) => {
      const next = !prev;
      soundEnabledRef.current = next;
      try {
        localStorage.setItem('st_admin_sound', next ? 'on' : 'off');
      } catch {}
      if (next) {
        playMoneyCameSound();
      }
      return next;
    });
  };

  // Sync initial tab from URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab') as Tab | null;
    if (tabParam && ['analytics', 'events', 'users', 'withdrawals', 'marketing'].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, []);

  const switchTab = (tab: Tab) => {
    setActiveTab(tab);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', tab);
    window.history.replaceState({}, '', url.toString());
  };

  const fetchAnalytics = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/analytics?range=${range}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data: AnalyticsPayload = await res.json();

      // Detect new incoming money events even when Ably isn't connected
      const recent = data.recentEvents || [];
      if (!seededMoneyIdsRef.current) {
        recent.forEach((ev) => {
          if (isIncomingMoneyEvent(ev)) seenMoneyIdsRef.current.add(ev.id);
        });
        seededMoneyIdsRef.current = true;
      } else {
        for (const ev of recent) {
          if (isIncomingMoneyEvent(ev) && !seenMoneyIdsRef.current.has(ev.id)) {
            triggerMoneyAlert(ev);
          }
        }
      }

      setAnalytics(data);
    } catch {
      // ignore transient network glitches
    } finally {
      setAnalyticsLoading(false);
    }
  }, [range, triggerMoneyAlert]);

  const fetchAdminData = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/data', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      setUsers(data.users || []);
      setWithdrawals(data.withdrawals || []);
      setConfig(data.config || null);
    } catch {
      // ignore transient network glitches
    } finally {
      setUsersLoading(false);
    }
  }, []);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([fetchAnalytics(), fetchAdminData()]);
    setIsRefreshing(false);
  };

  // Initial fetch + range updates
  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  useEffect(() => {
    fetchAdminData();
  }, [fetchAdminData]);

  // Periodic background sync every 10s when live mode is active
  useEffect(() => {
    if (!isLive) return;
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchAnalytics();
      if (activeTab === 'users' || activeTab === 'withdrawals') {
        fetchAdminData();
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [isLive, activeTab, fetchAnalytics, fetchAdminData]);

  // Real-Time Ably Subscription to `admin:analytics`
  const adminEmail = user?.primaryEmailAddress?.emailAddress?.toLowerCase();
  const adminClientId = user?.username?.toLowerCase() || adminEmail?.split('@')[0] || '';

  useEffect(() => {
    if (!isLive || !adminClientId) return;

    const client = new Ably.Realtime({
      authUrl: `/api/ably/token?clientId=${encodeURIComponent(adminClientId)}`,
      authMethod: 'GET',
    });

    client.connection.on('connected', () => setAblyConnected(true));
    client.connection.on('disconnected', () => setAblyConnected(false));
    client.connection.on('failed', () => setAblyConnected(false));

    const channel = client.channels.get('admin:analytics');

    const mergeLiveSession = (prev: AnalyticsPayload, incomingSession?: LiveSession | null): AnalyticsPayload => {
      if (!incomingSession) return prev;
      const now = Date.now();
      const map = new Map<string, LiveSession>();
      for (const s of prev.live.liveSessions) {
        if (now - s.lastSeenAt <= 5 * 60 * 1000) {
          map.set(s.sessionId, s);
        }
      }
      if (incomingSession.currentAction === 'session_end') {
        map.delete(incomingSession.sessionId);
      } else {
        const existing = map.get(incomingSession.sessionId);
        map.set(incomingSession.sessionId, {
          ...(existing || {}),
          ...incomingSession,
          startedAt: existing?.startedAt || incomingSession.startedAt,
          pageViews: Math.max(existing?.pageViews || 0, incomingSession.pageViews || 0),
          eventsCount: Math.max(existing?.eventsCount || 0, incomingSession.eventsCount || 0),
        });
      }
      const nextSessions = Array.from(map.values()).sort((a, b) => b.lastSeenAt - a.lastSeenAt);
      const activeNowCount = nextSessions.filter((s) => now - s.lastSeenAt <= 60_000).length;
      return {
        ...prev,
        live: {
          ...prev.live,
          activeNowCount,
          active5mCount: nextSessions.length,
          liveSessions: nextSessions.slice(0, 60),
        },
      };
    };

    channel.subscribe('telemetry', (msg) => {
      const { event, session } = (msg.data || {}) as {
        event?: StreamEventRecord;
        session?: LiveSession | null;
      };
      if (!event) return;

      if (isIncomingMoneyEvent(event)) {
        seededMoneyIdsRef.current = true;
        triggerMoneyAlert(event);
      }

      setAnalytics((prev) => {
        if (!prev) return prev;
        let next = mergeLiveSession(prev, session);

        if (!next.recentEvents.some((e) => e.id === event.id)) {
          const isPageView = event.type === 'page_view' || event.type === 'profile_view';
          const isClick = event.type === 'ui_click';
          const isError = event.category === 'error';
          const isCall = event.category === 'call';
          const isChat = event.category === 'chat';
          const isPayment = event.category === 'revenue';

          next = {
            ...next,
            recentEvents: [event, ...next.recentEvents].slice(0, 150),
            summary: {
              ...next.summary,
              today: {
                ...next.summary.today,
                totalEvents: next.summary.today.totalEvents + 1,
                pageViews: next.summary.today.pageViews + (isPageView ? 1 : 0),
                clicks: next.summary.today.clicks + (isClick ? 1 : 0),
                errors: next.summary.today.errors + (isError ? 1 : 0),
                calls: next.summary.today.calls + (isCall ? 1 : 0),
                chats: next.summary.today.chats + (isChat ? 1 : 0),
                payments: next.summary.today.payments + (isPayment ? 1 : 0),
                revenueInr: next.summary.today.revenueInr + (event.amount || 0),
              },
            },
          };
        }
        return next;
      });
    });

    channel.subscribe('heartbeat', (msg) => {
      const { session } = (msg.data || {}) as { session?: LiveSession | null };
      if (!session) return;
      setAnalytics((prev) => (prev ? mergeLiveSession(prev, session) : prev));
    });

    ablyRef.current = client;

    return () => {
      channel.unsubscribe();
      client.close();
      ablyRef.current = null;
      setAblyConnected(false);
    };
  }, [isLive, adminClientId, triggerMoneyAlert]);

  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.05 },
    },
  };

  const pendingWithdrawalsCount = withdrawals.filter((w) => w.status === 'PENDING').length;

  const menuItems = [
    { label: 'Live Analytics', icon: Activity, id: 'analytics' as const },
    { label: 'Event Firehose', icon: Radio, id: 'events' as const },
    { label: 'Users', icon: Users, id: 'users' as const },
    {
      label: 'Payouts & Infra',
      icon: Wallet,
      id: 'withdrawals' as const,
      badge: pendingWithdrawalsCount > 0 ? pendingWithdrawalsCount : undefined,
    },
    { label: 'Marketing', icon: Megaphone, id: 'marketing' as const },
  ];

  const inspectedUser = inspectEmail
    ? users.find((u) => u.email.toLowerCase() === inspectEmail.toLowerCase())
    : undefined;

  return (
    <div className="min-h-screen bg-background text-foreground font-sans flex overflow-hidden transition-colors">
      {/* SIDEBAR */}
      <aside className="hidden lg:flex flex-col w-64 bg-surface border-r border-border h-screen sticky top-0 z-50 transition-colors">
        <div className="p-6">
          <div className="flex items-center gap-1.5 cursor-pointer" onClick={() => router.push('/')}>
            <span className="text-lg font-medium tracking-tight text-foreground">Supertime Admin</span>
            <span className="text-[9px] font-bold uppercase tracking-widest bg-neo-pink text-white px-1.5 py-0.5 rounded-full shadow-sm">
              HQ
            </span>
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs font-mono text-muted">
            <span
              className={`w-2 h-2 rounded-full ${
                !isLive
                  ? 'bg-zinc-400'
                  : ablyConnected
                  ? 'bg-emerald-500 animate-pulse'
                  : 'bg-amber-400 animate-pulse'
              }`}
            />
            <span>
              {!isLive ? 'Paused' : ablyConnected ? 'Live Stream (Ably)' : 'Live Sync (10s)'}
            </span>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {menuItems.map((item) => (
            <button
              key={item.id}
              onClick={() => switchTab(item.id)}
              className={`w-full flex items-center justify-between px-4 py-2.5 rounded-md transition-all text-sm font-medium cursor-pointer ${
                activeTab === item.id
                  ? 'bg-background text-foreground shadow-sm border border-border'
                  : 'text-muted hover:bg-background hover:text-foreground border border-transparent'
              }`}
            >
              <span className="flex items-center gap-3">
                <item.icon className="w-4 h-4" />
                {item.label}
              </span>
              {item.badge !== undefined && (
                <span className="bg-amber-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="p-4 space-y-1 border-t border-border">
          <button
            onClick={() =>
              signOut(() => {
                window.location.href = '/';
              })
            }
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-muted hover:bg-background hover:text-foreground rounded-md transition-all cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </aside>

      {/* MOBILE NAV BOTTOM */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-surface border-t border-border z-50 px-2 py-2 shadow-[0_-4px_10px_rgba(0,0,0,0.05)] dark:shadow-none transition-colors">
        <div className="flex justify-around items-center">
          {menuItems.map((item) => (
            <button
              key={item.id}
              onClick={() => switchTab(item.id)}
              className={`flex flex-col items-center gap-1 p-1.5 transition-colors relative cursor-pointer ${
                activeTab === item.id ? 'text-foreground' : 'text-muted hover:text-foreground'
              }`}
            >
              <item.icon className="w-4 h-4" />
              <span className="text-[10px] font-medium tracking-tight text-center">
                {item.label.split(' ')[0]}
              </span>
              {item.badge !== undefined && (
                <span className="absolute top-0 right-0 w-2 h-2 rounded-full bg-amber-500" />
              )}
            </button>
          ))}
        </div>
      </nav>

      <main className="flex-1 h-screen overflow-y-auto custom-scrollbar bg-background pb-20 lg:pb-0 transition-colors">
        <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md px-5 py-4 flex justify-between items-center lg:px-10 lg:py-6 border-b border-border transition-colors">
          <div className="flex items-center gap-3">
            <h2 className="text-lg sm:text-xl font-bold text-foreground flex items-center gap-2">
              {menuItems.find((m) => m.id === activeTab)?.icon &&
                React.createElement(
                  menuItems.find((m) => m.id === activeTab)!.icon as React.ComponentType<{
                    className?: string;
                  }>,
                  { className: 'w-5 h-5 text-neo-pink' }
                )}
              {menuItems.find((m) => m.id === activeTab)?.label}
            </h2>
            {analytics && (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-mono bg-surface border border-border px-2.5 py-1 rounded-full text-foreground">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                {analytics.live.activeNowCount} online
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={toggleSound}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                soundEnabled
                  ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
                  : 'bg-surface text-muted border-border hover:text-foreground'
              }`}
              title={soundEnabled ? 'Mute payment alerts' : 'Enable payment cha-ching sound'}
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{soundEnabled ? 'Sound On' : 'Muted'}</span>
            </button>

            <button
              onClick={() => {
                unlockSoundEffects();
                playMoneyCameSound();
              }}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-surface border border-border text-muted hover:text-emerald-500 hover:border-emerald-500/30 transition-colors cursor-pointer"
              title="Test cha-ching payment sound"
            >
              <IndianRupee className="w-3 h-3" />
              Test
            </button>

            <button
              onClick={() => setIsLive((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                isLive
                  ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
                  : 'bg-surface text-muted border-border hover:text-foreground'
              }`}
              title={isLive ? 'Pause live updates' : 'Resume live updates'}
            >
              {isLive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isLive ? 'Live' : 'Paused'}</span>
            </button>

            <button
              onClick={handleManualRefresh}
              className="p-2 rounded-lg bg-surface border border-border text-muted hover:text-foreground transition-colors cursor-pointer"
              title="Refresh now"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>

            <div className="ml-1 flex items-center">
              <UserButton afterSignOutUrl="/" />
            </div>
          </div>
        </header>

        <div className="px-5 lg:px-10 pb-12 pt-6">
          <motion.div
            initial="hidden"
            animate="visible"
            variants={containerVariants}
            className="max-w-7xl mx-auto space-y-8"
          >
            {activeTab === 'analytics' && (
              <AnalyticsTab
                data={analytics}
                loading={analyticsLoading}
                range={range}
                onRangeChange={setRange}
                onInspectUser={(em) => setInspectEmail(em)}
                onOpenEventsTab={() => switchTab('events')}
              />
            )}
            {activeTab === 'events' && (
              <EventsTab
                events={analytics?.recentEvents || []}
                onInspectUser={(em) => setInspectEmail(em)}
              />
            )}
            {activeTab === 'users' && (
              <UsersTab
                users={users}
                loading={usersLoading}
                onRefresh={fetchAdminData}
                onInspectUser={(em) => setInspectEmail(em)}
              />
            )}
            {activeTab === 'withdrawals' && (
              <WithdrawalsTab
                withdrawals={withdrawals}
                config={config}
                onRefresh={fetchAdminData}
                onInspectUser={(em) => setInspectEmail(em)}
              />
            )}
            {activeTab === 'marketing' && <MarketingTab />}
          </motion.div>
        </div>
      </main>

      <UserInspectorDrawer
        email={inspectEmail}
        user={inspectedUser}
        onClose={() => setInspectEmail(null)}
      />

      {/* FLOATING MONEY CAME TOASTS */}
      <div className="fixed top-20 right-5 z-[110] flex flex-col gap-2 pointer-events-none max-w-[calc(100vw-2.5rem)]">
        <AnimatePresence>
          {moneyAlerts.map((alert) => (
            <motion.div
              key={alert.id}
              initial={{ opacity: 0, y: -16, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.15 } }}
              className="pointer-events-auto bg-surface border border-emerald-500/40 shadow-2xl rounded-2xl px-4 py-3 flex items-center gap-3 w-80"
            >
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                <IndianRupee className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-emerald-500">
                  {alert.amount > 0 ? `+₹${alert.amount.toLocaleString()} came in!` : 'Payment received!'}
                </div>
                <div className="text-xs text-muted truncate">
                  {alert.actor || 'Someone'}
                  {alert.target ? ` → ${alert.target}` : ''}
                  {alert.label ? ` · ${alert.label}` : ''}
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
