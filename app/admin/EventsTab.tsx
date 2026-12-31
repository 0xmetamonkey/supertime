'use client';

import React, { useMemo, useState } from 'react';
import { Search, Filter } from 'lucide-react';
import {
  CATEGORY_BADGE_STYLES,
  StreamEventRecord,
  formatRelativeTime,
} from './types';

interface EventsTabProps {
  events: StreamEventRecord[];
  onInspectUser: (email: string) => void;
}

const CATEGORIES = [
  'all',
  'navigation',
  'interaction',
  'call',
  'stream',
  'chat',
  'revenue',
  'growth',
  'error',
];

export default function EventsTab({ events, onInspectUser }: EventsTabProps) {
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((ev) => {
      if (category !== 'all' && ev.category !== category) return false;
      if (!q) return true;
      return (
        ev.type.toLowerCase().includes(q) ||
        ev.path.toLowerCase().includes(q) ||
        (ev.actorEmail || '').toLowerCase().includes(q) ||
        (ev.actorUsername || '').toLowerCase().includes(q) ||
        (ev.targetUsername || '').toLowerCase().includes(q) ||
        (ev.label || '').toLowerCase().includes(q)
      );
    });
  }, [events, category, search]);

  return (
    <div className="space-y-5">
      <div className="bg-surface border border-border rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-2 flex-wrap">
          <Filter className="w-4 h-4 text-muted mr-1" />
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                category === cat
                  ? 'bg-foreground text-background'
                  : 'bg-background border border-border text-muted hover:text-foreground'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by event, path, user, label..."
            className="w-full bg-background border border-border rounded-xl pl-9 pr-3 py-2 text-xs text-foreground focus:outline-none focus:border-neo-pink"
          />
        </div>
      </div>

      <div className="bg-surface border border-border rounded-2xl overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between bg-background/50">
          <span className="text-sm font-bold text-foreground">
            Live Event Firehose ({filtered.length})
          </span>
          <span className="text-xs font-mono text-muted">Latest 300 captured events</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface text-muted uppercase font-bold border-b border-border">
              <tr>
                <th className="p-4">Time</th>
                <th className="p-4">Event</th>
                <th className="p-4">Route</th>
                <th className="p-4">Actor</th>
                <th className="p-4">Details / Target</th>
                <th className="p-4">Context</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-muted">
                    No matching events found.
                  </td>
                </tr>
              ) : (
                filtered.map((ev) => (
                  <tr key={ev.id} className="hover:bg-background/50 transition-colors">
                    <td className="p-4 font-mono text-muted whitespace-nowrap">
                      <div>{formatRelativeTime(ev.ts)}</div>
                      <div className="text-[10px] opacity-70">
                        {new Date(ev.ts).toLocaleTimeString()}
                      </div>
                    </td>
                    <td className="p-4">
                      <span
                        className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${
                          CATEGORY_BADGE_STYLES[ev.category] || CATEGORY_BADGE_STYLES.system
                        }`}
                      >
                        {ev.type}
                      </span>
                    </td>
                    <td className="p-4 font-mono text-foreground">{ev.path}</td>
                    <td className="p-4">
                      {ev.actorEmail ? (
                        <button
                          onClick={() => onInspectUser(ev.actorEmail!)}
                          className="font-medium text-foreground hover:text-neo-pink underline decoration-dotted text-left cursor-pointer"
                        >
                          {ev.actorUsername ? `@${ev.actorUsername}` : ev.actorEmail}
                        </button>
                      ) : (
                        <span className="text-muted font-mono text-xs">
                          {ev.actorUsername
                            ? `@${ev.actorUsername}`
                            : ev.sessionId
                              ? `Guest (${ev.sessionId.slice(-6)})`
                              : 'Anonymous'}
                        </span>
                      )}
                    </td>
                    <td className="p-4 text-muted max-w-xs truncate">
                      {ev.amount && ev.amount > 0 && (
                        <span className="font-bold text-emerald-500 mr-2">₹{ev.amount}</span>
                      )}
                      {ev.targetUsername && (
                        <span className="text-foreground font-medium mr-2">→ @{ev.targetUsername}</span>
                      )}
                      {ev.label && <span>{ev.label}</span>}
                      {ev.referrer && (
                        <span className="ml-2 text-[10px] font-mono text-muted/80">
                          via {ev.referrer}
                        </span>
                      )}
                    </td>
                    <td className="p-4 font-mono text-muted whitespace-nowrap">
                      {[ev.device, ev.browser || ev.os, ev.city || ev.country]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
