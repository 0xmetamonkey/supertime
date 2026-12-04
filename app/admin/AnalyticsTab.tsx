'use client';

import React, { useState } from 'react';
import {
  Activity,
  Users,
  Eye,
  IndianRupee,
  MousePointerClick,
  PhoneCall,
  AlertTriangle,
  Radio,
  Globe,
  Smartphone,
  Monitor,
  Tablet,
  ArrowUpRight,
  ArrowDownRight,
  Zap,
  ExternalLink,
} from 'lucide-react';
import {
  AnalyticsPayload,
  CATEGORY_BADGE_STYLES,
  formatRelativeTime,
} from './types';

interface AnalyticsTabProps {
  data: AnalyticsPayload | null;
  loading: boolean;
  range: '7d' | '30d';
  onRangeChange: (r: '7d' | '30d') => void;
  onInspectUser: (email: string) => void;
  onOpenEventsTab: () => void;
}

function DeltaBadge({ current, previous }: { current: number; previous: number }) {
  if (previous === 0 && current === 0) {
    return <span className="text-[11px] text-muted font-mono">0% vs yday</span>;
  }
  if (previous === 0) {
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-500">
        <ArrowUpRight className="w-3 h-3" /> New today
      </span>
    );
  }
  const pct = Math.round(((current - previous) / previous) * 100);
  const up = pct >= 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[11px] font-semibold ${
        up ? 'text-emerald-500' : 'text-red-500'
      }`}
    >
      {up ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
      {Math.abs(pct)}% vs yday
    </span>
  );
}

function DeviceIcon({ device }: { device?: string }) {
  if (device === 'mobile') return <Smartphone className="w-3.5 h-3.5 text-muted" />;
  if (device === 'tablet') return <Tablet className="w-3.5 h-3.5 text-muted" />;
  return <Monitor className="w-3.5 h-3.5 text-muted" />;
}

export default function AnalyticsTab({
  data,
  loading,
  range,
  onRangeChange,
  onInspectUser,
  onOpenEventsTab,
}: AnalyticsTabProps) {
  const [chartMode, setChartMode] = useState<'24h' | 'daily'>('24h');
  const [chartMetric, setChartMetric] = useState<'events' | 'pageViews' | 'revenueInr' | 'calls'>('events');

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 bg-surface border border-border rounded-2xl" />
          ))}
        </div>
        <div className="h-72 bg-surface border border-border rounded-2xl" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-surface border border-border rounded-2xl p-10 text-center text-muted">
        Unable to load analytics data.
      </div>
    );
  }

  const { live, summary, timeseries, breakdowns, recentEvents } = data;
  const { today, yesterday, platform } = summary;

  const seriesPoints =
    chartMode === '24h'
      ? timeseries.hourly24h.map((h) => ({
          label: h.hour,
          value: h[chartMetric],
          secondary: h.errors,
        }))
      : timeseries.daily.map((d) => ({
          label: d.date.slice(5),
          value: chartMetric === 'events' ? d.totalEvents : d[chartMetric],
          secondary: d.uniqueVisitors,
        }));

  const maxVal = Math.max(1, ...seriesPoints.map((p) => p.value));

  return (
    <div className="space-y-8">
      {/* LIVE NOW BANNER */}
      <div className="bg-surface border border-border rounded-2xl p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="relative flex items-center justify-center w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
              <span className="absolute w-3 h-3 rounded-full bg-emerald-500 animate-ping opacity-75" />
              <span className="relative w-3 h-3 rounded-full bg-emerald-500" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h3 className="text-2xl font-bold text-foreground tabular-nums">
                  {live.activeNowCount} {live.activeNowCount === 1 ? 'person' : 'people'} online now
                </h3>
                <span className="text-xs font-mono text-muted bg-background border border-border px-2.5 py-0.5 rounded-full">
                  {live.active5mCount} active in last 5m
                </span>
              </div>
              <p className="text-xs text-muted mt-1">
                Tracking every route, click, call, payment, chat & error in real time
                {data.source === 'memory' && ' (Local memory store — connect KV for persistence)'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {live.liveBroadcasts.length > 0 ? (
              live.liveBroadcasts.map((b) => (
                <a
                  key={b.email}
                  href={b.username ? `/${b.username}` : '#'}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold bg-neo-pink/10 text-neo-pink border border-neo-pink/30 px-3 py-1.5 rounded-full hover:bg-neo-pink/20 transition-colors"
                >
                  <Radio className="w-3.5 h-3.5 animate-pulse" />
                  LIVE: @{b.username || b.email}
                </a>
              ))
            ) : (
              <span className="text-xs text-muted bg-background border border-border px-3 py-1.5 rounded-full">
                0 Live Broadcasts
              </span>
            )}
          </div>
        </div>
      </div>

      {/* KPI GRID */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface border border-border rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Page Views</span>
            <Eye className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-foreground tabular-nums">
            {today.pageViews.toLocaleString()}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <DeltaBadge current={today.pageViews} previous={yesterday.pageViews} />
            <span className="text-[11px] text-muted font-mono">{today.uniqueVisitors} UV</span>
          </div>
        </div>

        <div className="bg-surface border border-border rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Signed-In DAU</span>
            <Users className="w-4 h-4 text-purple-500" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-foreground tabular-nums">
            {today.dau.toLocaleString()}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <DeltaBadge current={today.dau} previous={yesterday.dau} />
            <span className="text-[11px] text-muted font-mono">{platform.totalUsers} reg</span>
          </div>
        </div>

        <div className="bg-surface border border-border rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Events</span>
            <MousePointerClick className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-foreground tabular-nums">
            {today.totalEvents.toLocaleString()}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <DeltaBadge current={today.totalEvents} previous={yesterday.totalEvents} />
            <span className="text-[11px] text-muted font-mono">{today.clicks} clicks</span>
          </div>
        </div>

        <div className="bg-surface border border-border rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Today Revenue</span>
            <IndianRupee className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-emerald-500 tabular-nums">
            ₹{today.revenueInr.toLocaleString()}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <DeltaBadge current={today.revenueInr} previous={yesterday.revenueInr} />
            <span className="text-[11px] text-muted font-mono">{today.payments} txns</span>
          </div>
        </div>
      </div>

      {/* SECONDARY PLATFORM METRICS STRIP */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        <div className="bg-surface border border-border rounded-xl px-4 py-3">
          <div className="text-[11px] text-muted uppercase font-semibold">Calls & Rooms</div>
          <div className="text-lg font-bold text-foreground mt-0.5 flex items-center gap-1.5">
            <PhoneCall className="w-3.5 h-3.5 text-purple-500" />
            {today.calls}
          </div>
        </div>
        <div className="bg-surface border border-border rounded-xl px-4 py-3">
          <div className="text-[11px] text-muted uppercase font-semibold">Chats & Pings</div>
          <div className="text-lg font-bold text-foreground mt-0.5 flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-cyan-500" />
            {today.chats}
          </div>
        </div>
        <div className="bg-surface border border-border rounded-xl px-4 py-3">
          <div className="text-[11px] text-muted uppercase font-semibold">Signups Today</div>
          <div className="text-lg font-bold text-foreground mt-0.5">{today.signups}</div>
        </div>
        <div className="bg-surface border border-border rounded-xl px-4 py-3">
          <div className="text-[11px] text-muted uppercase font-semibold">Client Errors</div>
          <div className={`text-lg font-bold mt-0.5 flex items-center gap-1.5 ${today.errors > 0 ? 'text-red-500' : 'text-foreground'}`}>
            <AlertTriangle className="w-3.5 h-3.5" />
            {today.errors}
          </div>
        </div>
        <div className="bg-surface border border-border rounded-xl px-4 py-3">
          <div className="text-[11px] text-muted uppercase font-semibold">Platform Rev</div>
          <div className="text-lg font-bold text-foreground mt-0.5">
            ₹{(platform.totalRevenue + platform.totalCommission + platform.planRevenue).toLocaleString()}
          </div>
        </div>
        <div className="bg-surface border border-border rounded-xl px-4 py-3">
          <div className="text-[11px] text-muted uppercase font-semibold">Pending Payouts</div>
          <div className="text-lg font-bold text-amber-500 mt-0.5">
            ₹{platform.pendingWithdrawalsInr.toLocaleString()} ({platform.pendingWithdrawalsCount})
          </div>
        </div>
      </div>

      {/* TRAFFIC & ACTIVITY CHART */}
      <div className="bg-surface border border-border rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
              <Activity className="w-4 h-4 text-neo-pink" />
              Activity Timeline
            </h3>
            <p className="text-xs text-muted">
              {chartMode === '24h' ? 'Hourly breakdown over the last 24 hours (UTC)' : `Daily breakdown over the last ${range}`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex bg-background border border-border rounded-lg p-0.5 text-xs">
              {(['events', 'pageViews', 'calls', 'revenueInr'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setChartMetric(m)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    chartMetric === m ? 'bg-surface text-foreground shadow-sm' : 'text-muted hover:text-foreground'
                  }`}
                >
                  {m === 'events' ? 'Events' : m === 'pageViews' ? 'Views' : m === 'calls' ? 'Calls' : 'Revenue'}
                </button>
              ))}
            </div>
            <div className="inline-flex bg-background border border-border rounded-lg p-0.5 text-xs">
              <button
                onClick={() => setChartMode('24h')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  chartMode === '24h' ? 'bg-surface text-foreground shadow-sm' : 'text-muted hover:text-foreground'
                }`}
              >
                24h
              </button>
              <button
                onClick={() => {
                  setChartMode('daily');
                  onRangeChange('7d');
                }}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  chartMode === 'daily' && range === '7d'
                    ? 'bg-surface text-foreground shadow-sm'
                    : 'text-muted hover:text-foreground'
                }`}
              >
                7d
              </button>
              <button
                onClick={() => {
                  setChartMode('daily');
                  onRangeChange('30d');
                }}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  chartMode === 'daily' && range === '30d'
                    ? 'bg-surface text-foreground shadow-sm'
                    : 'text-muted hover:text-foreground'
                }`}
              >
                30d
              </button>
            </div>
          </div>
        </div>

        <div className="h-48 flex items-end gap-1.5 pt-4">
          {seriesPoints.map((pt, i) => {
            const pct = Math.max(pt.value > 0 ? 6 : 2, Math.round((pt.value / maxVal) * 100));
            return (
              <div key={`${pt.label}-${i}`} className="flex-1 flex flex-col items-center group relative h-full justify-end">
                <div className="opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none absolute -top-7 z-10 bg-foreground text-background text-[10px] font-mono font-bold px-2 py-0.5 rounded whitespace-nowrap shadow">
                  {pt.label}: {chartMetric === 'revenueInr' ? `₹${pt.value}` : pt.value}
                </div>
                <div
                  style={{ height: `${pct}%` }}
                  className={`w-full rounded-t-md transition-all ${
                    pt.value > 0
                      ? chartMetric === 'revenueInr'
                        ? 'bg-emerald-500/80 group-hover:bg-emerald-500'
                        : 'bg-neo-pink/80 group-hover:bg-neo-pink'
                      : 'bg-border/60'
                  }`}
                />
                {(seriesPoints.length <= 12 || i % 3 === 0 || i === seriesPoints.length - 1) && (
                  <span className="text-[10px] font-mono text-muted mt-1.5 truncate max-w-full">
                    {pt.label}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* LIVE SESSIONS + RECENT EVENT FIREHOSE */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* LIVE SESSIONS */}
        <div className="bg-surface border border-border rounded-2xl overflow-hidden shadow-sm flex flex-col">
          <div className="p-5 border-b border-border flex items-center justify-between bg-background/50">
            <div>
              <h3 className="font-bold text-foreground flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Live Active Users ({live.liveSessions.length})
              </h3>
              <p className="text-xs text-muted">Where visitors and users are right now</p>
            </div>
          </div>
          <div className="divide-y divide-border max-h-96 overflow-y-auto custom-scrollbar">
            {live.liveSessions.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">No active sessions in the last 5 minutes.</div>
            ) : (
              live.liveSessions.map((sess) => {
                const isNow = data.timestamp - sess.lastSeenAt <= 60_000;
                return (
                  <div key={sess.sessionId} className="p-4 hover:bg-background/50 transition-colors flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            isNow ? 'bg-emerald-500' : 'bg-amber-400'
                          }`}
                        />
                        {sess.email ? (
                          <button
                            onClick={() => onInspectUser(sess.email!)}
                            className="font-semibold text-sm text-foreground hover:text-neo-pink truncate text-left cursor-pointer"
                          >
                            {sess.username ? `@${sess.username}` : sess.email}
                          </button>
                        ) : (
                          <span className="font-medium text-sm text-muted truncate">
                            Guest ({sess.visitorId.slice(-6)})
                          </span>
                        )}
                        <span className="text-[10px] font-mono text-muted bg-background border border-border px-1.5 py-0.5 rounded">
                          {sess.pageViews}p · {sess.eventsCount}e
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-1 text-xs text-muted">
                        <span className="font-mono text-foreground/80 truncate">{sess.path}</span>
                        {sess.currentAction && sess.currentAction !== 'browsing' && (
                          <span className="text-[10px] bg-neo-pink/10 text-neo-pink px-1.5 py-0.5 rounded font-mono">
                            {sess.currentAction}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0 flex flex-col items-end gap-1">
                      <div className="flex items-center gap-1.5 text-xs text-muted">
                        <DeviceIcon device={sess.device} />
                        <span>{sess.country || 'Local'}</span>
                      </div>
                      <span className="text-[11px] font-mono text-muted">
                        {formatRelativeTime(sess.lastSeenAt)}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* LIVE EVENT STREAM PREVIEW */}
        <div className="bg-surface border border-border rounded-2xl overflow-hidden shadow-sm flex flex-col">
          <div className="p-5 border-b border-border flex items-center justify-between bg-background/50">
            <div>
              <h3 className="font-bold text-foreground">Real-Time Event Stream</h3>
              <p className="text-xs text-muted">Live firehose across all routes & APIs</p>
            </div>
            <button
              onClick={onOpenEventsTab}
              className="text-xs font-semibold text-neo-pink hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Full Firehose <ExternalLink className="w-3 h-3" />
            </button>
          </div>
          <div className="divide-y divide-border max-h-96 overflow-y-auto custom-scrollbar">
            {recentEvents.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">Waiting for events...</div>
            ) : (
              recentEvents.slice(0, 25).map((ev) => (
                <div key={ev.id} className="p-3.5 hover:bg-background/50 transition-colors flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${
                          CATEGORY_BADGE_STYLES[ev.category] || CATEGORY_BADGE_STYLES.system
                        }`}
                      >
                        {ev.type}
                      </span>
                      <span className="text-xs font-mono text-foreground truncate">{ev.path}</span>
                      {ev.amount && ev.amount > 0 && (
                        <span className="text-xs font-bold text-emerald-500">₹{ev.amount}</span>
                      )}
                    </div>
                    <div className="text-xs text-muted mt-1 flex items-center gap-2 truncate">
                      {ev.actorEmail ? (
                        <button
                          onClick={() => onInspectUser(ev.actorEmail!)}
                          className="hover:text-foreground underline decoration-dotted cursor-pointer"
                        >
                          {ev.actorUsername ? `@${ev.actorUsername}` : ev.actorEmail}
                        </button>
                      ) : (
                        <span>{ev.actorUsername ? `@${ev.actorUsername}` : 'Guest'}</span>
                      )}
                      {ev.targetUsername && <span>→ @{ev.targetUsername}</span>}
                      {ev.label && <span className="text-foreground/70 truncate">· {ev.label}</span>}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-muted shrink-0">
                    {formatRelativeTime(ev.ts)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* BREAKDOWNS GRID */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Top Pages */}
        <BreakdownCard title="Top Routes Today" items={breakdowns.topPages} emptyText="No page views yet" />
        {/* Top Clicks */}
        <BreakdownCard title="Top Clicked Elements" items={breakdowns.topClicks} emptyText="No clicks recorded yet" />
        {/* Top Creators */}
        <BreakdownCard
          title="Most Active Creators"
          items={breakdowns.topCreators.map((c) => ({ name: `@${c.name}`, count: c.count }))}
          emptyText="No creator activity yet"
        />
        {/* Event Types */}
        <BreakdownCard title="Event Breakdown" items={breakdowns.topEvents} emptyText="No events yet" />
        {/* Devices & Countries */}
        <BreakdownCard
          title="Devices & Geo"
          icon={<Globe className="w-4 h-4 text-muted" />}
          items={[
            ...breakdowns.devices.map((d) => ({ name: `Device: ${d.name}`, count: d.count })),
            ...breakdowns.countries.slice(0, 5).map((c) => ({ name: `Country: ${c.name}`, count: c.count })),
          ]}
          emptyText="No device/geo data yet"
        />
        {/* Referrers */}
        <BreakdownCard title="Traffic Sources / UTM" items={breakdowns.referrers} emptyText="Direct traffic only" />
      </div>
    </div>
  );
}

function BreakdownCard({
  title,
  items,
  emptyText,
  icon,
}: {
  title: string;
  items: Array<{ name: string; count: number }>;
  emptyText: string;
  icon?: React.ReactNode;
}) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <div className="bg-surface border border-border rounded-2xl p-5 shadow-sm">
      <h4 className="font-bold text-sm text-foreground mb-4 flex items-center justify-between">
        <span>{title}</span>
        {icon}
      </h4>
      {items.length === 0 ? (
        <p className="text-xs text-muted py-4 text-center">{emptyText}</p>
      ) : (
        <div className="space-y-2.5">
          {items.slice(0, 8).map((item) => {
            const pct = Math.max(4, Math.round((item.count / max) * 100));
            return (
              <div key={item.name} className="space-y-1">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-mono text-foreground truncate" title={item.name}>
                    {item.name}
                  </span>
                  <span className="font-mono font-bold text-muted shrink-0">
                    {item.count.toLocaleString()}
                  </span>
                </div>
                <div className="w-full h-1.5 bg-background rounded-full overflow-hidden">
                  <div className="h-full bg-neo-pink/75 rounded-full" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
