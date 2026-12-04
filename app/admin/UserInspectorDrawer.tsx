'use client';

import React, { useEffect, useState } from 'react';
import { X, Clock, MapPin, Monitor, Activity } from 'lucide-react';
import {
  AdminUser,
  CATEGORY_BADGE_STYLES,
  StreamEventRecord,
  formatRelativeTime,
} from './types';

interface UserInspectorDrawerProps {
  email: string | null;
  user?: AdminUser;
  onClose: () => void;
}

export default function UserInspectorDrawer({
  email,
  user,
  onClose,
}: UserInspectorDrawerProps) {
  const [loadedEmail, setLoadedEmail] = useState<string | null>(null);
  const [timeline, setTimeline] = useState<StreamEventRecord[]>([]);
  const [meta, setMeta] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    if (!email) return;
    let cancelled = false;
    fetch(`/api/admin/analytics?userEmail=${encodeURIComponent(email)}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        setTimeline(data.userTimeline || []);
        setMeta(data.userMeta || null);
        setLoadedEmail(email);
      })
      .catch(() => {
        if (!cancelled) setLoadedEmail(email);
      });

    return () => {
      cancelled = true;
    };
  }, [email]);

  if (!email) return null;

  const loading = loadedEmail !== email;

  return (
    <div className="fixed inset-0 z-[90] flex justify-end">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-xs"
        onClick={onClose}
      />
      <aside className="relative w-full max-w-lg bg-surface border-l border-border h-full flex flex-col shadow-2xl z-10">
        <div className="p-6 border-b border-border flex items-start justify-between gap-4 bg-background/50">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-bold text-foreground truncate">
                {user?.username && user.username !== 'N/A' ? `@${user.username}` : email}
              </h3>
              {user?.isVerified && (
                <span className="bg-blue-500/10 text-blue-500 border border-blue-500/20 px-2 py-0.5 rounded text-[10px] font-bold uppercase">
                  Verified
                </span>
              )}
              {user?.isLive && (
                <span className="bg-neo-pink/10 text-neo-pink border border-neo-pink/20 px-2 py-0.5 rounded text-[10px] font-bold uppercase">
                  Live
                </span>
              )}
            </div>
            <p className="text-xs font-mono text-muted mt-1 truncate">{email}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-background text-muted hover:text-foreground transition-colors cursor-pointer"
            aria-label="Close user inspector"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* USER SUMMARY CARDS */}
        <div className="p-6 border-b border-border grid grid-cols-2 gap-3">
          <div className="bg-background border border-border rounded-xl p-3">
            <div className="text-[10px] uppercase font-semibold text-muted">Wallet Balance</div>
            <div className="text-lg font-bold text-emerald-500 font-mono mt-0.5">
              {user?.balance ?? 0} TKN
            </div>
          </div>
          <div className="bg-background border border-border rounded-xl p-3">
            <div className="text-[10px] uppercase font-semibold text-muted">Withdrawable</div>
            <div className="text-lg font-bold text-foreground font-mono mt-0.5">
              ₹{user?.withdrawable ?? 0}
            </div>
          </div>
          <div className="bg-background border border-border rounded-xl p-3 col-span-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Last seen: {formatRelativeTime((meta?.lastSeenAt as number) || user?.lastSeenAt)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Monitor className="w-3.5 h-3.5" />
              {(meta?.device as string) || user?.device || 'Unknown'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" />
              {(meta?.country as string) || user?.country || 'Unknown'}
            </span>
          </div>
        </div>

        {/* USER ACTIVITY TIMELINE */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar">
          <h4 className="text-xs font-bold uppercase tracking-wider text-muted flex items-center gap-2">
            <Activity className="w-3.5 h-3.5 text-neo-pink" />
            Recent Activity Timeline ({loading ? '...' : timeline.length})
          </h4>

          {loading ? (
            <div className="text-sm text-muted py-6">Loading user activity...</div>
          ) : timeline.length === 0 ? (
            <div className="text-sm text-muted py-6 text-center bg-background border border-border rounded-xl">
              No tracked events recorded for this user yet.
            </div>
          ) : (
            <div className="space-y-3">
              {timeline.map((ev) => (
                <div
                  key={ev.id}
                  className="bg-background border border-border rounded-xl p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${
                        CATEGORY_BADGE_STYLES[ev.category] || CATEGORY_BADGE_STYLES.system
                      }`}
                    >
                      {ev.type}
                    </span>
                    <span className="text-[11px] font-mono text-muted">
                      {formatRelativeTime(ev.ts)}
                    </span>
                  </div>
                  <div className="text-xs font-mono text-foreground">{ev.path}</div>
                  {(ev.label || ev.targetUsername || ev.amount) && (
                    <div className="text-xs text-muted flex items-center gap-2 flex-wrap">
                      {ev.amount && ev.amount > 0 && (
                        <span className="font-bold text-emerald-500">₹{ev.amount}</span>
                      )}
                      {ev.targetUsername && <span>→ @{ev.targetUsername}</span>}
                      {ev.label && <span>{ev.label}</span>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
