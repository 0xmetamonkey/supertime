export interface LiveSession {
  sessionId: string;
  visitorId: string;
  email?: string;
  username?: string;
  path: string;
  title?: string;
  device: string;
  browser?: string;
  os?: string;
  country?: string;
  city?: string;
  referrer?: string;
  startedAt: number;
  lastSeenAt: number;
  pageViews: number;
  eventsCount: number;
  currentAction?: string;
}

export interface StreamEventRecord {
  id: string;
  ts: number;
  type: string;
  category: string;
  path: string;
  label?: string;
  actorEmail?: string;
  actorUsername?: string;
  targetUsername?: string;
  amount?: number;
  device?: string;
  browser?: string;
  os?: string;
  country?: string;
  city?: string;
  referrer?: string;
  sessionId?: string;
  metadata?: Record<string, unknown>;
}

export interface DaySummary {
  totalEvents: number;
  pageViews: number;
  clicks: number;
  errors: number;
  calls: number;
  streams: number;
  chats: number;
  payments: number;
  signups: number;
  revenueInr: number;
  uniqueVisitors: number;
  dau: number;
}

export interface AnalyticsPayload {
  source: 'kv' | 'memory';
  timestamp: number;
  live: {
    activeNowCount: number;
    active5mCount: number;
    liveSessions: LiveSession[];
    liveBroadcasts: Array<{ email: string; username?: string }>;
  };
  summary: {
    today: DaySummary;
    yesterday: DaySummary;
    platform: {
      totalRevenue: number;
      totalCommission: number;
      planRevenue: number;
      pendingWithdrawalsCount: number;
      pendingWithdrawalsInr: number;
      totalUsers: number;
      totalCreators: number;
      waitlistCount: number;
    };
  };
  timeseries: {
    hourly24h: Array<{
      hour: string;
      key: string;
      events: number;
      pageViews: number;
      calls: number;
      payments: number;
      revenueInr: number;
      errors: number;
    }>;
    daily: Array<DaySummary & { date: string }>;
  };
  breakdowns: {
    topPages: Array<{ name: string; count: number }>;
    topEvents: Array<{ name: string; count: number }>;
    topClicks: Array<{ name: string; count: number }>;
    topCreators: Array<{ name: string; count: number }>;
    devices: Array<{ name: string; count: number }>;
    countries: Array<{ name: string; count: number }>;
    referrers: Array<{ name: string; count: number }>;
  };
  recentEvents: StreamEventRecord[];
}

export interface AdminUser {
  email: string;
  username: string;
  role: string;
  balance: number;
  withdrawable: number;
  isVerified: boolean;
  isDisabled: boolean;
  isLive?: boolean;
  lastSeenAt?: number;
  lastPath?: string;
  lastEvent?: string;
  device?: string;
  country?: string;
}

export interface AdminWithdrawal {
  id: string;
  email: string;
  amount: number;
  upiId: string;
  timestamp: number;
  status: 'PENDING' | 'COMPLETED' | 'REJECTED';
  processedAt?: number;
}

export interface AdminConfig {
  agoraAppId: string;
  agoraCert: string;
  kvConnected?: boolean;
  ablyConfigured?: boolean;
  razorpayConfigured?: boolean;
  resendConfigured?: boolean;
}

export function formatRelativeTime(ts?: number): string {
  if (!ts) return 'Never';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 5) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  return `${days}d ago`;
}

export const CATEGORY_BADGE_STYLES: Record<string, string> = {
  navigation: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
  interaction: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20',
  call: 'bg-purple-500/10 text-purple-500 border-purple-500/20',
  stream: 'bg-neo-pink/10 text-neo-pink border-neo-pink/20',
  chat: 'bg-cyan-500/10 text-cyan-500 border-cyan-500/20',
  revenue: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
  growth: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
  error: 'bg-red-500/10 text-red-500 border-red-500/20',
  presence: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20',
  system: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20',
};
